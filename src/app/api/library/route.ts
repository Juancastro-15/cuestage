import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { ensureGlobalLibrarySeeded } from '@/lib/seed-library';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  try {
    await ensureGlobalLibrarySeeded();

    const q = request.nextUrl.searchParams.get('q')?.trim() || null;
    const key = request.nextUrl.searchParams.get('key')?.trim() || null;
    const tag = request.nextUrl.searchParams.get('tag')?.trim().toLowerCase() || null;
    const rawGroupId = request.nextUrl.searchParams.get('groupId')?.trim() || null;

    // Si tu songs.group_id es UUID, ignora valores mal formados para evitar 500 (22P02).
    // Si tu songs.group_id es TEXT, cambia esta validación por rawGroupId.
    const validGroupId = rawGroupId && UUID_REGEX.test(rawGroupId) ? rawGroupId : null;

    const qPattern = q ? `%${q}%` : null;

    const songs = validGroupId
      ? await sql`
          SELECT
            g.*,
            EXISTS (
              SELECT 1
              FROM songs s
              WHERE s.group_id = ${validGroupId}::uuid
                AND s.source_global_song_id = g.id
            ) AS already_in_group
          FROM global_songs g
          WHERE (${qPattern}::text IS NULL OR g.title ILIKE ${qPattern} OR COALESCE(g.artist, '') ILIKE ${qPattern})
            AND (${key}::text IS NULL OR g.original_key = ${key})
            AND (${tag}::text IS NULL OR ${tag} = ANY(g.tags))
          ORDER BY g.title ASC
        `
      : await sql`
          SELECT
            g.*,
            FALSE AS already_in_group
          FROM global_songs g
          WHERE (${qPattern}::text IS NULL OR g.title ILIKE ${qPattern} OR COALESCE(g.artist, '') ILIKE ${qPattern})
            AND (${key}::text IS NULL OR g.original_key = ${key})
            AND (${tag}::text IS NULL OR ${tag} = ANY(g.tags))
          ORDER BY g.title ASC
        `;

    return NextResponse.json({ songs });
  } catch (error) {
    console.error('GET /api/library:', error);
    return NextResponse.json(
      { error: 'No se pudo cargar la biblioteca global' },
      { status: 500 }
    );
  }
}