import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

async function checkDirectorBySetlist(setlistId: string, userId: string) {
  const rows = await sql`
    SELECT gm.role
    FROM setlists s
    JOIN group_members gm ON gm.group_id = s.group_id
    WHERE s.id = ${setlistId} AND gm.user_id = ${userId}
    LIMIT 1
  `;
  return rows[0]?.role === 'director';
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id, itemId } = await context.params;
    if (!(await checkDirectorBySetlist(id, user.id))) {
      return NextResponse.json(
        { error: 'Solo un director puede editar el setlist' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const [existing] = await sql`
      SELECT *
      FROM setlist_items
      WHERE id = ${itemId} AND setlist_id = ${id}
      LIMIT 1
    `;
    if (!existing) {
      return NextResponse.json({ error: 'Ítem no encontrado' }, { status: 404 });
    }

    const targetKey = body.target_key !== undefined ? body.target_key : existing.target_key;
    const bpmOverride =
      body.bpm_override !== undefined ? body.bpm_override : existing.bpm_override;
    const directorCues =
      body.director_cues !== undefined ? body.director_cues : existing.director_cues;
    const position = body.position !== undefined ? body.position : existing.position;

    const [updated] = await sql`
      UPDATE setlist_items
      SET
        target_key = ${targetKey},
        bpm_override = ${bpmOverride},
        director_cues = ${directorCues},
        position = ${position}
      WHERE id = ${itemId} AND setlist_id = ${id}
      RETURNING *
    `;

    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error('PATCH /api/setlists/[id]/items/[itemId]:', error);
    return NextResponse.json({ error: 'Error al actualizar el ítem' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id, itemId } = await context.params;
    if (!(await checkDirectorBySetlist(id, user.id))) {
      return NextResponse.json(
        { error: 'Solo un director puede quitar canciones' },
        { status: 403 }
      );
    }

    const [deleted] = await sql`
      DELETE FROM setlist_items
      WHERE id = ${itemId} AND setlist_id = ${id}
      RETURNING id
    `;
    if (!deleted) {
      return NextResponse.json({ error: 'Ítem no encontrado' }, { status: 404 });
    }

    const remaining = await sql`
      SELECT id
      FROM setlist_items
      WHERE setlist_id = ${id}
      ORDER BY position ASC, id ASC
    `;
    for (let i = 0; i < remaining.length; i++) {
      await sql`
        UPDATE setlist_items
        SET position = ${i + 1}
        WHERE id = ${remaining[i].id} AND setlist_id = ${id}
      `;
    }

    return NextResponse.json({ ok: true, deletedItemId: deleted.id });
  } catch (error) {
    console.error('DELETE /api/setlists/[id]/items/[itemId]:', error);
    return NextResponse.json({ error: 'Error al quitar canción' }, { status: 500 });
  }
}