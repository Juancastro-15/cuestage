import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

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
      const [member] = await sql`
        SELECT role FROM group_members
        WHERE group_id = ${groupId} AND user_id = ${user.id}
        LIMIT 1
      `;
      if (!member) {
        return NextResponse.json(
          { error: 'No perteneces a este grupo' },
          { status: 403 }
        );
      }

      const songs = q
        ? await sql`
            SELECT
              s.*,
              (sf.song_id IS NOT NULL) AS is_favorite
            FROM songs s
            LEFT JOIN song_favorites sf
              ON sf.song_id = s.id AND sf.user_id = ${user.id}
            WHERE s.group_id = ${groupId}
              AND (s.title ILIKE ${'%' + q + '%'} OR COALESCE(s.artist, '') ILIKE ${'%' + q + '%'})
            ORDER BY s.title ASC
          `
        : await sql`
            SELECT
              s.*,
              (sf.song_id IS NOT NULL) AS is_favorite
            FROM songs s
            LEFT JOIN song_favorites sf
              ON sf.song_id = s.id AND sf.user_id = ${user.id}
            WHERE s.group_id = ${groupId}
            ORDER BY s.title ASC
          `;

      const favoriteSongIds = songs
        .filter((s) => Boolean(s.is_favorite))
        .map((s) => s.id as string);

      return NextResponse.json({ songs, favorite_song_ids: favoriteSongIds });
    }

    const songs = q
      ? await sql`
          SELECT
            s.*,
            (sf.song_id IS NOT NULL) AS is_favorite
          FROM songs s
          INNER JOIN group_members gm
            ON gm.group_id = s.group_id AND gm.user_id = ${user.id}
          LEFT JOIN song_favorites sf
            ON sf.song_id = s.id AND sf.user_id = ${user.id}
          WHERE s.title ILIKE ${'%' + q + '%'} OR COALESCE(s.artist, '') ILIKE ${'%' + q + '%'}
          ORDER BY s.title ASC
        `
      : await sql`
          SELECT
            s.*,
            (sf.song_id IS NOT NULL) AS is_favorite
          FROM songs s
          INNER JOIN group_members gm
            ON gm.group_id = s.group_id AND gm.user_id = ${user.id}
          LEFT JOIN song_favorites sf
            ON sf.song_id = s.id AND sf.user_id = ${user.id}
          ORDER BY s.title ASC
        `;

    const favoriteSongIds = songs
      .filter((s) => Boolean(s.is_favorite))
      .map((s) => s.id as string);

    return NextResponse.json({ songs, favorite_song_ids: favoriteSongIds });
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
      const [firstDirectorGroup] = await sql`
        SELECT group_id
        FROM group_members
        WHERE user_id = ${user.id} AND role = 'director'
        ORDER BY joined_at ASC
        LIMIT 1
      `;
      targetGroupId = firstDirectorGroup?.group_id;
    }

    if (!targetGroupId) {
      return NextResponse.json(
        { error: 'Debes pertenecer a un grupo como director para crear canciones' },
        { status: 403 }
      );
    }

    const [membership] = await sql`
      SELECT role FROM group_members
      WHERE group_id = ${targetGroupId} AND user_id = ${user.id}
      LIMIT 1
    `;

    if (!membership || membership.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director del grupo puede agregar canciones al repertorio' },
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

    return NextResponse.json({ song: { ...song, is_favorite: false } }, { status: 201 });
  } catch (error) {
    console.error('POST /api/songs:', error);
    return NextResponse.json({ error: 'Error al crear canción' }, { status: 500 });
  }
}