import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { transposeChordPro } from '@/lib/transpose';
import { getSessionUser } from '@/lib/auth';

const addItemSchema = z.object({
  song_id: z.string().uuid(),
  position: z.number().int().min(1).optional(),
  target_key: z.string().min(1).max(10).nullable().optional(),
  bpm_override: z.number().int().min(1).max(299).nullable().optional(),
  director_cues: z.string().nullable().optional(),
});

const patchSetlistSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  event_date: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  ordered_item_ids: z.array(z.string().uuid()).optional(),
});

const patchItemSchema = z.object({
  target_key: z.string().min(1).max(10).nullable().optional(),
  bpm_override: z.number().int().min(1).max(299).nullable().optional(),
  director_cues: z.string().nullable().optional(),
  position: z.number().int().min(1).optional(),
});

async function getSetlistGroupRole(setlistId: string, userId: string) {
  const [row] = await sql`
    SELECT
      sl.id AS setlist_id,
      sl.group_id,
      gm.role
    FROM setlists sl
    LEFT JOIN group_members gm
      ON gm.group_id = sl.group_id AND gm.user_id = ${userId}
    WHERE sl.id = ${setlistId}
    LIMIT 1
  `;
  return row ?? null;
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

    const [setlist] = await sql`SELECT * FROM setlists WHERE id = ${id}`;
    if (!setlist) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }

    if (setlist.group_id) {
      const [member] = await sql`
        SELECT role FROM group_members
        WHERE group_id = ${setlist.group_id} AND user_id = ${user.id}
        LIMIT 1
      `;
      if (!member) {
        return NextResponse.json(
          { error: 'No perteneces al grupo de este setlist' },
          { status: 403 }
        );
      }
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
    const access = await getSetlistGroupRole(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }
    if (access.group_id && access.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director del grupo puede agregar canciones al setlist' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = addItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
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
    const access = await getSetlistGroupRole(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }
    if (access.group_id && access.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director del grupo puede editar eventos o setlists' },
        { status: 403 }
      );
    }

    const itemId = request.nextUrl.searchParams.get('itemId');
    const body = await request.json();

    if (itemId) {
      const parsedItem = patchItemSchema.safeParse(body);
      if (!parsedItem.success) {
        return NextResponse.json(
          { error: 'Datos inválidos', details: parsedItem.error.flatten() },
          { status: 400 }
        );
      }

      const d = parsedItem.data;
      const [updatedItem] = await sql`
        UPDATE setlist_items
        SET
          target_key = ${d.target_key !== undefined ? d.target_key : sql`target_key`},
          bpm_override = ${d.bpm_override !== undefined ? d.bpm_override : sql`bpm_override`},
          director_cues = ${d.director_cues !== undefined ? d.director_cues : sql`director_cues`},
          position = ${d.position !== undefined ? d.position : sql`position`}
        WHERE id = ${itemId} AND setlist_id = ${setlistId}
        RETURNING *
      `;

      if (!updatedItem) {
        return NextResponse.json({ error: 'Ítem no encontrado en este setlist' }, { status: 404 });
      }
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

    let updatedSetlist = null;
    if (hasMetaUpdates) {
      const [row] = await sql`
        UPDATE setlists
        SET
          name = ${d.name !== undefined ? d.name : sql`name`},
          event_date = ${d.event_date !== undefined ? d.event_date : sql`event_date`},
          notes = ${d.notes !== undefined ? d.notes : sql`notes`}
        WHERE id = ${setlistId}
        RETURNING *
      `;
      updatedSetlist = row ?? null;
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
    const access = await getSetlistGroupRole(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }
    if (access.group_id && access.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director del grupo puede eliminar ítems o setlists' },
        { status: 403 }
      );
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