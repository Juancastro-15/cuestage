import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string; memberUserId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId, memberUserId } = await context.params;

    const [actor] = await sql`
      SELECT role
      FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;
    if (!actor || actor.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede quitar miembros' },
        { status: 403 }
      );
    }

    const [target] = await sql`
      SELECT role
      FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${memberUserId}
      LIMIT 1
    `;
    if (!target) {
      return NextResponse.json({ error: 'Miembro no encontrado' }, { status: 404 });
    }

    if (target.role === 'director') {
      const [dirCount] = await sql`
        SELECT COUNT(*)::int AS total
        FROM group_members
        WHERE group_id = ${groupId} AND role = 'director'
      `;
      if ((dirCount?.total ?? 0) <= 1) {
        return NextResponse.json(
          { error: 'No puedes quitar al último director del grupo' },
          { status: 400 }
        );
      }
    }

    await sql`
      DELETE FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${memberUserId}
    `;

    return NextResponse.json({ ok: true, removedUserId: memberUserId });
  } catch (error) {
    console.error('DELETE /api/groups/[groupId]/members/[memberUserId]:', error);
    return NextResponse.json({ error: 'Error al quitar miembro' }, { status: 500 });
  }
}