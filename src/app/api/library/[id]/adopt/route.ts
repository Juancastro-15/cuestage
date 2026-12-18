import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const adoptSchema = z.object({
  groupId: z.string().min(1),
  setlistId: z.string().min(1).nullable().optional(),
  targetKey: z.string().min(1).max(10).nullable().optional(),
  bpmOverride: z.number().int().min(1).max(299).nullable().optional(),
  directorCues: z.string().max(500).nullable().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await context.params;
    const globalSongId = id?.trim();
    if (!globalSongId) {
      return NextResponse.json({ error: 'ID de canción inválido' }, { status: 400 });
    }

    const body = await request.json();
    const parsed = adoptSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { groupId, setlistId, targetKey, bpmOverride, directorCues } = parsed.data;

    const [membership] = await sql`
      SELECT role FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;

    if (!membership || membership.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director del grupo puede copiar o agregar canciones al repertorio' },
        { status: 403 }
      );
    }

    const [globalSong] = await sql`
      SELECT * FROM global_songs
      WHERE id = ${globalSongId}
      LIMIT 1
    `;

    if (!globalSong) {
      return NextResponse.json(
        { error: 'Canción no encontrada en la biblioteca global' },
        { status: 404 }
      );
    }

    const [existingSong] = await sql`
      SELECT * FROM songs
      WHERE group_id = ${groupId} AND source_global_song_id = ${globalSong.id}
      LIMIT 1
    `;

    let groupSong = existingSong;
    let alreadyExisted = Boolean(existingSong);

    if (!groupSong) {
      const [inserted] = await sql`
        INSERT INTO songs (
          title, artist, original_key, bpm, time_signature, content_chordpro, general_notes, group_id, source_global_song_id
        )
        VALUES (
          ${globalSong.title},
          ${globalSong.artist ?? null},
          ${globalSong.original_key},
          ${globalSong.bpm ?? null},
          ${globalSong.time_signature ?? '4/4'},
          ${globalSong.content_chordpro},
          ${globalSong.general_notes ?? null},
          ${groupId},
          ${globalSong.id}
        )
        ON CONFLICT (group_id, source_global_song_id) DO NOTHING
        RETURNING *
      `;

      if (inserted) {
        groupSong = inserted;
      } else {
        const [raceSong] = await sql`
          SELECT * FROM songs
          WHERE group_id = ${groupId} AND source_global_song_id = ${globalSong.id}
          LIMIT 1
        `;
        groupSong = raceSong;
        alreadyExisted = true;
      }
    }

    let setlistItem = null;

    if (setlistId) {
      const [setlist] = await sql`
        SELECT id FROM setlists
        WHERE id = ${setlistId} AND group_id = ${groupId}
        LIMIT 1
      `;

      if (!setlist) {
        return NextResponse.json(
          { error: 'El setlist no pertenece al grupo seleccionado' },
          { status: 400 }
        );
      }

      const [posRow] = await sql`
        SELECT COALESCE(MAX(position), 0) + 1 AS next_pos
        FROM setlist_items
        WHERE setlist_id = ${setlistId}
      `;
      const nextPos = Number(posRow?.next_pos ?? 1);

      const [insertedItem] = await sql`
        INSERT INTO setlist_items (
          setlist_id, song_id, position, effective_key, effective_bpm, director_cues
        )
        VALUES (
          ${setlistId},
          ${groupSong.id},
          ${nextPos},
          ${targetKey ?? groupSong.original_key},
          ${bpmOverride ?? groupSong.bpm ?? null},
          ${directorCues ?? null}
        )
        RETURNING *
      `;
      setlistItem = insertedItem;
    }

    return NextResponse.json({
      song: groupSong,
      setlistItem,
      alreadyExisted,
    });
  } catch (error) {
    console.error('POST /api/library/[id]/adopt:', error);
    return NextResponse.json(
      { error: 'No se pudo adoptar la canción al grupo' },
      { status: 500 }
    );
  }
}