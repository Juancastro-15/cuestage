import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

const createSongSchema = z.object({
  title: z.string().min(1).max(180),
  artist: z.string().max(140).nullable().optional(),
  original_key: z.string().min(1).max(10).default('C'),
  bpm: z.number().int().min(1).max(299).nullable().optional(),
  time_signature: z.string().min(1).max(10).default('4/4'),
  content_chordpro: z.string().min(1),
  general_notes: z.string().nullable().optional(),
  group_id: z.string().uuid().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const q = request.nextUrl.searchParams.get('q')?.trim();
    const groupId = request.nextUrl.searchParams.get('groupId');

    if (groupId) {
      const role = await getGroupMemberRole(groupId, user.id);
      if (!role) {
        return NextResponse.json(
          { error: 'No perteneces a este grupo' },
          { status: 403 }
        );
      }

      const songs = q
        ? await sql`
            SELECT
              s.*,
              (sf.song_id IS NOT NULL) AS is_favorite,
              COALESCE(sub.status, 'none') AS library_status,
              (sub.id IS NOT NULL AND sub.status IN ('pending', 'approved')) AS has_library_submission
            FROM songs s
            LEFT JOIN song_favorites sf
              ON sf.song_id = s.id AND sf.user_id = ${user.id}
            LEFT JOIN LATERAL (
              SELECT id, status
              FROM global_song_submissions gss
              WHERE gss.source_song_id = s.id
                AND gss.group_id = s.group_id
                AND gss.status IN ('pending', 'approved')
              ORDER BY gss.created_at DESC
              LIMIT 1
            ) sub ON true
            WHERE s.group_id = ${groupId}
              AND (s.title ILIKE ${'%' + q + '%'} OR COALESCE(s.artist, '') ILIKE ${'%' + q + '%'})
            ORDER BY s.title ASC
          `
        : await sql`
            SELECT
              s.*,
              (sf.song_id IS NOT NULL) AS is_favorite,
              COALESCE(sub.status, 'none') AS library_status,
              (sub.id IS NOT NULL AND sub.status IN ('pending', 'approved')) AS has_library_submission
            FROM songs s
            LEFT JOIN song_favorites sf
              ON sf.song_id = s.id AND sf.user_id = ${user.id}
            LEFT JOIN LATERAL (
              SELECT id, status
              FROM global_song_submissions gss
              WHERE gss.source_song_id = s.id
                AND gss.group_id = s.group_id
                AND gss.status IN ('pending', 'approved')
              ORDER BY gss.created_at DESC
              LIMIT 1
            ) sub ON true
            WHERE s.group_id = ${groupId}
            ORDER BY s.title ASC
          `;

      const favoriteSongIds = songs
        .filter((s) => Boolean(s.is_favorite))
        .map((s) => s.id as string);

      const submittedSongIds = songs
        .filter((s) => Boolean(s.has_library_submission))
        .map((s) => s.id as string);

      return NextResponse.json({
        songs,
        favorite_song_ids: favoriteSongIds,
        submitted_song_ids: submittedSongIds,
      });
    }

    const songs = q
      ? await sql`
          SELECT
            s.*,
            (sf.song_id IS NOT NULL) AS is_favorite,
            COALESCE(sub.status, 'none') AS library_status,
            (sub.id IS NOT NULL AND sub.status IN ('pending', 'approved')) AS has_library_submission
          FROM songs s
          INNER JOIN group_members gm
            ON gm.group_id = s.group_id AND gm.user_id = ${user.id}
          LEFT JOIN song_favorites sf
            ON sf.song_id = s.id AND sf.user_id = ${user.id}
          LEFT JOIN LATERAL (
            SELECT id, status
            FROM global_song_submissions gss
            WHERE gss.source_song_id = s.id
              AND gss.group_id = s.group_id
              AND gss.status IN ('pending', 'approved')
            ORDER BY gss.created_at DESC
            LIMIT 1
          ) sub ON true
          WHERE s.title ILIKE ${'%' + q + '%'} OR COALESCE(s.artist, '') ILIKE ${'%' + q + '%'}
          ORDER BY s.title ASC
        `
      : await sql`
          SELECT
            s.*,
            (sf.song_id IS NOT NULL) AS is_favorite,
            COALESCE(sub.status, 'none') AS library_status,
            (sub.id IS NOT NULL AND sub.status IN ('pending', 'approved')) AS has_library_submission
          FROM songs s
          INNER JOIN group_members gm
            ON gm.group_id = s.group_id AND gm.user_id = ${user.id}
          LEFT JOIN song_favorites sf
            ON sf.song_id = s.id AND sf.user_id = ${user.id}
          LEFT JOIN LATERAL (
            SELECT id, status
            FROM global_song_submissions gss
            WHERE gss.source_song_id = s.id
              AND gss.group_id = s.group_id
              AND gss.status IN ('pending', 'approved')
            ORDER BY gss.created_at DESC
            LIMIT 1
          ) sub ON true
          ORDER BY s.title ASC
        `;

    const favoriteSongIds = songs
      .filter((s) => Boolean(s.is_favorite))
      .map((s) => s.id as string);

    const submittedSongIds = songs
      .filter((s) => Boolean(s.has_library_submission))
      .map((s) => s.id as string);

    return NextResponse.json({
      songs,
      favorite_song_ids: favoriteSongIds,
      submitted_song_ids: submittedSongIds,
    });
  } catch (error) {
    console.error('GET /api/songs:', error);
    return NextResponse.json({ error: 'Error al listar canciones' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createSongSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    let targetGroupId = d.group_id;

    if (!targetGroupId) {
      const memberships = await sql`
        SELECT group_id, role
        FROM group_members
        WHERE user_id = ${user.id}
        ORDER BY joined_at ASC
      `;
      const allowed = memberships.find((m) =>
        hasGroupPermission(String(m.role) as never, 'add_edit_song')
      );
      targetGroupId = allowed?.group_id;
    }

    if (!targetGroupId) {
      return NextResponse.json(
        { error: 'No tienes permiso para agregar canciones en ningún grupo' },
        { status: 403 }
      );
    }

    const role = await getGroupMemberRole(targetGroupId, user.id);
    if (!role || !hasGroupPermission(role, 'add_edit_song')) {
      return NextResponse.json(
        { error: 'No tienes permiso para agregar canciones al repertorio' },
        { status: 403 }
      );
    }

    const [song] = await sql`
      INSERT INTO songs (
        title, artist, original_key, bpm, time_signature, content_chordpro, general_notes, group_id
      )
      VALUES (
        ${d.title},
        ${d.artist ?? null},
        ${d.original_key},
        ${d.bpm ?? null},
        ${d.time_signature},
        ${d.content_chordpro},
        ${d.general_notes ?? null},
        ${targetGroupId}
      )
      RETURNING *
    `;

    return NextResponse.json(
      {
        song: {
          ...song,
          is_favorite: false,
          library_status: 'none',
          has_library_submission: false,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/songs:', error);
    return NextResponse.json({ error: 'Error al crear canción' }, { status: 500 });
  }
}