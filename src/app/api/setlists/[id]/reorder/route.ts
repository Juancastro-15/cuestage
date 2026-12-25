import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const reorderSchema = z.object({
  ordered_item_ids: z.array(z.string().uuid()),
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
    const [authRow] = await sql`
      SELECT gm.role
      FROM setlists s
      JOIN group_members gm ON gm.group_id = s.group_id
      WHERE s.id = ${id} AND gm.user_id = ${user.id}
      LIMIT 1
    `;
    if (!authRow) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }
    if (authRow.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede reordenar' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = reorderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const orderedIds = parsed.data.ordered_item_ids;
    for (let i = 0; i < orderedIds.length; i++) {
      await sql`
        UPDATE setlist_items
        SET position = ${i + 1}
        WHERE id = ${orderedIds[i]} AND setlist_id = ${id}
      `;
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('PATCH /api/setlists/[id]/reorder:', error);
    return NextResponse.json({ error: 'Error al reordenar el setlist' }, { status: 500 });
  }
}