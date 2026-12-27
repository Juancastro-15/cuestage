import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

const patchSongSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  artist: z.string().trim().max(140).nullable().optional(),
  original_key: z.string().trim().min(1).max(10).optional(),
  bpm: z.number().int().min(1).max(299).nullable().optional(),
  content_chordpro: z.string().min(1).optional(),
  general_notes: z.string().nullable().optional(),
  sync_global: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await context.params;
    const [current] = await sql`
      SELECT *
      FROM songs
      WHERE id = ${id}
      LIMIT 1
    `;
    if (!current) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    let memberRole: string | null = null;
    if (current.group_id) {
      memberRole = await getGroupMemberRole(String(current.group_id), user.id);
      if (!memberRole || !hasGroupPermission(memberRole as never, 'add_edit_song')) {
        return NextResponse.json(
          { error: 'No tienes permiso para editar canciones' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = patchSongSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nextTitle = d.title ?? current.title;
    const nextArtist = d.artist !== undefined ? d.artist : current.artist;
    const nextKey = d.original_key ?? current.original_key;
    const nextBpm = d.bpm !== undefined ? d.bpm : current.bpm;
    const nextChordPro = d.content_chordpro ?? current.content_chordpro;
    const nextNotes =
      d.general_notes !== undefined ? d.general_notes : current.general_notes;

    const [updated] = await sql`
      UPDATE songs
      SET
        title = ${nextTitle},
        artist = ${nextArtist},
        original_key = ${nextKey},
        bpm = ${nextBpm},
        content_chordpro = ${nextChordPro},
        general_notes = ${nextNotes},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    const normalizedUserRole = String(user.role ?? '').trim().toLowerCase();
    const normalizedMemberRole = String(memberRole ?? '').trim().toLowerCase();
    const canSyncGlobal =
      normalizedUserRole === 'director' ||
      normalizedMemberRole === 'administrador' ||
      normalizedMemberRole === 'director' ||
      normalizedMemberRole === 'admin' ||
      normalizedMemberRole === 'owner';

    let syncedGlobal = false;
    let globalSongId: string | null = null;
    let syncReason:
      | 'linked'
      | 'matched'
      | 'not_director'
      | 'not_found'
      | 'global_song' = canSyncGlobal ? 'not_found' : 'not_director';

    const shouldSyncGlobal = Boolean(d.sync_global) && canSyncGlobal;

    if (shouldSyncGlobal) {
      if (!current.group_id) {
        syncedGlobal = true;
        globalSongId = String(updated.id);
        syncReason = 'global_song';
      } else {
        const currentRow = current as Record<string, unknown>;
        const linkedGlobalId =
          currentRow.source_global_song_id ??
          currentRow.global_song_id ??
          null;

        if (linkedGlobalId) {
          const [globalUpdated] = await sql`
            UPDATE global_songs
            SET
              title = ${nextTitle},
              artist = ${nextArtist},
              original_key = ${nextKey},
              bpm = ${nextBpm},
              content_chordpro = ${nextChordPro},
              general_notes = ${nextNotes},
              updated_at = NOW()
            WHERE id = ${String(linkedGlobalId)}
            RETURNING id
          `;
          if (globalUpdated) {
            syncedGlobal = true;
            globalSongId = String(globalUpdated.id);
            syncReason = 'linked';
          }
        }

        if (!syncedGlobal) {
          const currentTitle = String(current.title ?? '').trim().toLowerCase();
          const currentArtist = String(current.artist ?? '').trim().toLowerCase();

          const candidates = await sql`
            SELECT id, title, artist
            FROM global_songs
            WHERE lower(trim(title)) = ${currentTitle}
          `;

          const exactMatch = candidates.find(
            (row) => String(row.artist ?? '').trim().toLowerCase() === currentArtist
          );

          if (exactMatch) {
            const [globalUpdated] = await sql`
              UPDATE global_songs
              SET
                title = ${nextTitle},
                artist = ${nextArtist},
                original_key = ${nextKey},
                bpm = ${nextBpm},
                content_chordpro = ${nextChordPro},
                general_notes = ${nextNotes},
                updated_at = NOW()
              WHERE id = ${String(exactMatch.id)}
              RETURNING id
            `;
            if (globalUpdated) {
              syncedGlobal = true;
              globalSongId = String(globalUpdated.id);
              syncReason = 'matched';
            }
          }
        }
      }
    }

    return NextResponse.json({
      song: updated,
      syncedGlobal,
      globalSongId,
      syncReason,
      debugRole: { userRole: user.role, memberRole },
    });
  } catch (error) {
    console.error('PATCH /api/songs/[id]:', error);
    return NextResponse.json(
      { error: 'Error al actualizar la canción' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await context.params;
    const [current] = await sql`
      SELECT id, group_id
      FROM songs
      WHERE id = ${id}
      LIMIT 1
    `;
    if (!current) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    if (current.group_id) {
      const role = await getGroupMemberRole(String(current.group_id), user.id);
      if (!role || !hasGroupPermission(role, 'delete_song')) {
        return NextResponse.json(
          { error: 'No tienes permiso para eliminar canciones' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    await sql`DELETE FROM setlist_items WHERE song_id = ${id}`;
    const [deleted] = await sql`
      DELETE FROM songs
      WHERE id = ${id}
      RETURNING id
    `;
    if (!deleted) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (error) {
    console.error('DELETE /api/songs/[id]:', error);
    return NextResponse.json(
      { error: 'Error al eliminar la canción' },
      { status: 500 }
    );
  }
}