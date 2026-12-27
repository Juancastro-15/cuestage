import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

const createSongSchema = z.object({
  title: z.string().trim().min(1).max(180),
  artist: z.string().trim().max(140).nullable().optional(),
  original_key: z.string().trim().min(1).max(10).default('C'),
  bpm: z.number().int().min(1).max(299).nullable().optional(),
  time_signature: z.string().trim().min(1).max(10).default('4/4'),
  content_chordpro: z.string().min(1),
  general_notes: z.string().nullable().optional(),
  group_id: z.string().uuid().optional(),
  source_global_song_id: z.string().trim().min(1).max(120).nullable().optional(),
});

type SongRow = Record<string, unknown> & {
  id: string;
  group_id?: string;
  source_global_song_id?: string | null;
  is_favorite?: boolean;
  library_status?: 'none' | 'pending' | 'approved' | 'rejected';
  has_library_submission?: boolean;
};

async function attachSubmissionStatus(
  songs: SongRow[],
  groupId?: string | null
): Promise<string[]> {
  const defaultStatus = (list: SongRow[]) => {
    for (const s of list) {
      s.library_status = 'none';
      s.has_library_submission = false;
    }
    return [];
  };

  if (songs.length === 0) {
    return [];
  }

  const songIds = Array.from(new Set(songs.map((s) => String(s.id)).filter(Boolean)));
  if (songIds.length === 0) {
    return defaultStatus(songs);
  }

  try {
    const rows = groupId
      ? await sql`
          SELECT source_song_id::text AS source_song_id, status, created_at
          FROM global_song_submissions
          WHERE source_group_id::text = ${groupId}::text
            AND source_song_id::text = ANY(${songIds}::text[])
            AND status IN ('pending', 'approved')
          ORDER BY created_at DESC
        `
      : await sql`
          SELECT source_song_id::text AS source_song_id, status, created_at
          FROM global_song_submissions
          WHERE source_song_id::text = ANY(${songIds}::text[])
            AND status IN ('pending', 'approved')
          ORDER BY created_at DESC
        `;

    const statusBySongId = new Map<string, 'pending' | 'approved'>();
    for (const row of rows) {
      const songId = row.source_song_id ? String(row.source_song_id) : '';
      const status = row.status === 'approved' ? 'approved' : 'pending';
      if (songId && !statusBySongId.has(songId)) {
        statusBySongId.set(songId, status);
      }
    }

    const submittedSongIds: string[] = [];
    for (const s of songs) {
      const id = String(s.id);
      const status = statusBySongId.get(id);
      if (status) {
        s.library_status = status;
        s.has_library_submission = true;
        submittedSongIds.push(id);
      } else {
        s.library_status = 'none';
        s.has_library_submission = false;
      }
    }

    return submittedSongIds;
  } catch (err) {
    console.warn('GET /api/songs submissions lookup fallback:', err);
    return defaultStatus(songs);
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: 'No autenticado' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const rawQ = request.nextUrl.searchParams.get('q')?.trim();
    const q = rawQ ? rawQ : undefined;
    const groupId = request.nextUrl.searchParams.get('groupId')?.trim() || null;

    if (groupId) {
      const role = await getGroupMemberRole(groupId, user.id);
      if (!role) {
        return NextResponse.json(
          { error: 'No perteneces a este grupo' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      const songs = (q
        ? await sql`
            SELECT
              s.*,
              (sf.song_id IS NOT NULL) AS is_favorite
            FROM songs s
            LEFT JOIN song_favorites sf
              ON sf.song_id::text = s.id::text AND sf.user_id::text = ${user.id}::text
            WHERE s.group_id::text = ${groupId}::text
              AND (s.title ILIKE ${'%' + q + '%'} OR COALESCE(s.artist, '') ILIKE ${'%' + q + '%'})
            ORDER BY s.title ASC
          `
        : await sql`
            SELECT
              s.*,
              (sf.song_id IS NOT NULL) AS is_favorite
            FROM songs s
            LEFT JOIN song_favorites sf
              ON sf.song_id::text = s.id::text AND sf.user_id::text = ${user.id}::text
            WHERE s.group_id::text = ${groupId}::text
            ORDER BY s.title ASC
          `) as SongRow[];

      const submittedSongIds = await attachSubmissionStatus(songs, groupId);
      const favoriteSongIds = songs
        .filter((s) => Boolean(s.is_favorite))
        .map((s) => String(s.id));

      return NextResponse.json(
        {
          songs,
          favorite_song_ids: favoriteSongIds,
          submitted_song_ids: submittedSongIds,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const songs = (q
      ? await sql`
          SELECT
            s.*,
            (sf.song_id IS NOT NULL) AS is_favorite
          FROM songs s
          INNER JOIN group_members gm
            ON gm.group_id::text = s.group_id::text AND gm.user_id::text = ${user.id}::text
          LEFT JOIN song_favorites sf
            ON sf.song_id::text = s.id::text AND sf.user_id::text = ${user.id}::text
          WHERE s.title ILIKE ${'%' + q + '%'} OR COALESCE(s.artist, '') ILIKE ${'%' + q + '%'}
          ORDER BY s.title ASC
        `
      : await sql`
          SELECT
            s.*,
            (sf.song_id IS NOT NULL) AS is_favorite
          FROM songs s
          INNER JOIN group_members gm
            ON gm.group_id::text = s.group_id::text AND gm.user_id::text = ${user.id}::text
          LEFT JOIN song_favorites sf
            ON sf.song_id::text = s.id::text AND sf.user_id::text = ${user.id}::text
          ORDER BY s.title ASC
        `) as SongRow[];

    const submittedSongIds = await attachSubmissionStatus(songs);
    const favoriteSongIds = songs
      .filter((s) => Boolean(s.is_favorite))
      .map((s) => String(s.id));

    return NextResponse.json(
      {
        songs,
        favorite_song_ids: favoriteSongIds,
        submitted_song_ids: submittedSongIds,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('GET /api/songs:', error);
    return NextResponse.json(
      { error: 'Error al listar canciones' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: 'No autenticado' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json();
    const parsed = createSongSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const d = parsed.data;
    let targetGroupId: string | undefined = d.group_id;

    if (!targetGroupId) {
      const memberships = await sql`
        SELECT group_id, role
        FROM group_members
        WHERE user_id::text = ${user.id}::text
        ORDER BY joined_at ASC
      `;
      const allowed = memberships.find((m) =>
        hasGroupPermission(String(m.role) as never, 'add_edit_song')
      );
      targetGroupId = allowed?.group_id ? String(allowed.group_id) : undefined;
    }

    if (!targetGroupId) {
      return NextResponse.json(
        { error: 'No tienes permiso para agregar canciones en ningún grupo' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const role = await getGroupMemberRole(targetGroupId, user.id);
    if (!role || !hasGroupPermission(role, 'add_edit_song')) {
      return NextResponse.json(
        { error: 'No tienes permiso para agregar canciones al repertorio' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const [song] = await sql`
      INSERT INTO songs (
        title,
        artist,
        original_key,
        bpm,
        time_signature,
        content_chordpro,
        general_notes,
        group_id,
        source_global_song_id
      )
      VALUES (
        ${d.title},
        ${d.artist ?? null},
        ${d.original_key},
        ${d.bpm ?? null},
        ${d.time_signature},
        ${d.content_chordpro},
        ${d.general_notes ?? null},
        ${targetGroupId},
        ${d.source_global_song_id ?? null}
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
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('POST /api/songs:', error);
    return NextResponse.json(
      { error: 'Error al crear canción' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}