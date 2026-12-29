import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { transposeChordPro } from '@/lib/transpose';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

const addItemSchema = z.object({
  song_id: z.string().uuid(),
  position: z.number().int().min(1).optional(),
  target_key: z.string().trim().min(1).max(10).nullable().optional(),
  bpm_override: z.number().int().min(1).max(299).nullable().optional(),
  director_cues: z.string().nullable().optional(),
});

const patchSetlistSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().nullable().optional(),
  ordered_item_ids: z.array(z.string().uuid()).optional(),
});

const patchItemSchema = z.object({
  target_key: z.string().trim().min(1).max(10).nullable().optional(),
  bpm_override: z.number().int().min(1).max(299).nullable().optional(),
  director_cues: z.string().nullable().optional(),
  position: z.number().int().min(1).optional(),
});

async function getSetlistAccess(setlistId: string, userId: string) {
  const [setlist] = await sql`
    SELECT *
    FROM setlists
    WHERE id = ${setlistId}
    LIMIT 1
  `;
  if (!setlist) return null;

  if (!setlist.group_id) {
    return { setlist, role: null };
  }

  const role = await getGroupMemberRole(String(setlist.group_id), userId);
  return { setlist, role };
}

async function recompactPositions(setlistId: string) {
  const remaining = await sql`
    SELECT id
    FROM setlist_items
    WHERE setlist_id = ${setlistId}
    ORDER BY position ASC, id ASC
  `;
  for (let i = 0; i < remaining.length; i++) {
    await sql`
      UPDATE setlist_items
      SET position = ${i + 1}
      WHERE id = ${remaining[i].id} AND setlist_id = ${setlistId}
    `;
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await context.params;
    const access = await getSetlistAccess(id, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }

    const { setlist, role } = access;
    if (setlist.group_id && !role) {
      return NextResponse.json(
        { error: 'No perteneces al grupo de este setlist' },
        { status: 403 }
      );
    }

    const rows = await sql`
      SELECT
        si.id AS item_id,
        si.position,
        si.target_key,
        si.bpm_override,
        si.director_cues,
        s.id AS song_id,
        s.title,
        s.artist,
        s.original_key,
        s.bpm,
        s.time_signature,
        s.content_chordpro,
        s.sections_json,
        s.arrangement_json,
        s.general_notes
      FROM setlist_items si
      INNER JOIN songs s ON s.id = si.song_id
      WHERE si.setlist_id = ${id}
      ORDER BY si.position ASC
    `;

    const items = rows.map((row) => {
      const effectiveKey = row.target_key || row.original_key;
      const effectiveBpm = row.bpm_override ?? row.bpm;
      const transposedChordpro = transposeChordPro(
        row.content_chordpro,
        row.original_key,
        effectiveKey
      );

      return {
        item_id: row.item_id,
        position: row.position,
        song_id: row.song_id,
        title: row.title,
        artist: row.artist,
        original_key: row.original_key,
        effective_key: effectiveKey,
        effective_bpm: effectiveBpm,
        time_signature: row.time_signature,
        director_cues: row.director_cues,
        general_notes: row.general_notes,
        content_chordpro: transposedChordpro,
        sections_json: row.sections_json ?? null,
        arrangement_json: row.arrangement_json ?? null,
      };
    });

    return NextResponse.json({ setlist, items });
  } catch (error) {
    console.error('GET /api/setlists/[id]:', error);
    return NextResponse.json({ error: 'Error al cargar setlist' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id: setlistId } = await context.params;
    const access = await getSetlistAccess(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }

    if (access.setlist.group_id) {
      if (!access.role || !hasGroupPermission(access.role, 'edit_repertoire')) {
        return NextResponse.json(
          { error: 'No tienes permiso para agregar canciones al setlist' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = addItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [songExists] = await sql`
      SELECT id FROM songs WHERE id = ${d.song_id} LIMIT 1
    `;
    if (!songExists) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    let position = d.position;
    if (!position) {
      const [maxRow] = await sql`
        SELECT COALESCE(MAX(position), 0) + 1 AS next_pos
        FROM setlist_items
        WHERE setlist_id = ${setlistId}
      `;
      position = Number(maxRow.next_pos);
    }

    const [item] = await sql`
      INSERT INTO setlist_items (setlist_id, song_id, position, target_key, bpm_override, director_cues)
      VALUES (
        ${setlistId},
        ${d.song_id},
        ${position},
        ${d.target_key ?? null},
        ${d.bpm_override ?? null},
        ${d.director_cues ?? null}
      )
      RETURNING *
    `;

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error('POST /api/setlists/[id]:', error);
    return NextResponse.json({ error: 'Error al agregar canción al setlist' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id: setlistId } = await context.params;
    const access = await getSetlistAccess(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }

    if (access.setlist.group_id) {
      if (!access.role || !hasGroupPermission(access.role, 'edit_repertoire')) {
        return NextResponse.json(
          { error: 'No tienes permiso para editar eventos o setlists' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    const itemId = request.nextUrl.searchParams.get('itemId');
    const body = await request.json().catch(() => null);

    if (itemId) {
      const parsedItem = patchItemSchema.safeParse(body);
      if (!parsedItem.success) {
        return NextResponse.json(
          { error: 'Datos inválidos', details: parsedItem.error.flatten() },
          { status: 400 }
        );
      }

      const [existingItem] = await sql`
        SELECT *
        FROM setlist_items
        WHERE id = ${itemId} AND setlist_id = ${setlistId}
        LIMIT 1
      `;
      if (!existingItem) {
        return NextResponse.json({ error: 'Ítem no encontrado en este setlist' }, { status: 404 });
      }

      const d = parsedItem.data;
      const [updatedItem] = await sql`
        UPDATE setlist_items
        SET
          target_key = ${d.target_key !== undefined ? d.target_key : existingItem.target_key},
          bpm_override = ${d.bpm_override !== undefined ? d.bpm_override : existingItem.bpm_override},
          director_cues = ${d.director_cues !== undefined ? d.director_cues : existingItem.director_cues},
          position = ${d.position !== undefined ? d.position : existingItem.position}
        WHERE id = ${itemId} AND setlist_id = ${setlistId}
        RETURNING *
      `;

      return NextResponse.json({ item: updatedItem });
    }

    const parsed = patchSetlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;

    if (Array.isArray(d.ordered_item_ids) && d.ordered_item_ids.length > 0) {
      for (let i = 0; i < d.ordered_item_ids.length; i++) {
        await sql`
          UPDATE setlist_items
          SET position = ${i + 1}
          WHERE id = ${d.ordered_item_ids[i]} AND setlist_id = ${setlistId}
        `;
      }
    }

    const hasMetaUpdates =
      d.name !== undefined || d.event_date !== undefined || d.notes !== undefined;

    let updatedSetlist = access.setlist;
    if (hasMetaUpdates) {
      const [row] = await sql`
        UPDATE setlists
        SET
          name = ${d.name !== undefined ? d.name : access.setlist.name},
          event_date = ${d.event_date !== undefined ? d.event_date : access.setlist.event_date},
          notes = ${d.notes !== undefined ? d.notes : access.setlist.notes}
        WHERE id = ${setlistId}
        RETURNING *
      `;
      if (row) updatedSetlist = row;
    }

    return NextResponse.json({ ok: true, setlist: updatedSetlist });
  } catch (error) {
    console.error('PATCH /api/setlists/[id]:', error);
    return NextResponse.json({ error: 'Error al actualizar' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id: setlistId } = await context.params;
    const access = await getSetlistAccess(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }

    if (access.setlist.group_id) {
      if (!access.role || !hasGroupPermission(access.role, 'edit_repertoire')) {
        return NextResponse.json(
          { error: 'No tienes permiso para eliminar ítems o setlists' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    const itemId = request.nextUrl.searchParams.get('itemId');

    if (itemId) {
      const [deletedItem] = await sql`
        DELETE FROM setlist_items
        WHERE id = ${itemId} AND setlist_id = ${setlistId}
        RETURNING id
      `;
      if (!deletedItem) {
        return NextResponse.json({ error: 'Ítem no encontrado en este setlist' }, { status: 404 });
      }
      await recompactPositions(setlistId);
      return NextResponse.json({ deletedItemId: deletedItem.id });
    }

    const [deleted] = await sql`DELETE FROM setlists WHERE id = ${setlistId} RETURNING id`;
    if (!deleted) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }
    return NextResponse.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('DELETE /api/setlists/[id]:', error);
    return NextResponse.json({ error: 'Error al eliminar' }, { status: 500 });
  }
}