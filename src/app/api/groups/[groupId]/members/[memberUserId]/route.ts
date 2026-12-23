import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { hasGroupPermission, normalizeGroupRole } from '@/lib/group-permissions';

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
    if (!memberUserId) {
      return NextResponse.json({ error: 'Falta memberUserId' }, { status: 400 });
    }

    const [actor] = await sql`
      SELECT role
      FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;
    const actorRole = actor ? normalizeGroupRole(String(actor.role)) : null;
    if (!actorRole || !hasGroupPermission(actorRole, 'remove_members')) {
      return NextResponse.json(
        { error: 'Sin permiso para quitar miembros' },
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

    if (normalizeGroupRole(String(target.role)) === 'propietario') {
      return NextResponse.json(
        { error: 'No se puede quitar al Propietario del grupo' },
        { status: 403 }
      );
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