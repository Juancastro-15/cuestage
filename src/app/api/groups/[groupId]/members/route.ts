import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const updateRoleSchema = z.object({
  member_user_id: z.string().uuid(),
  role: z.enum(['director', 'musico']),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const { groupId } = await context.params;

  const [membership] = await sql`
    SELECT role FROM group_members
    WHERE group_id = ${groupId} AND user_id = ${user.id}
    LIMIT 1
  `;
  if (!membership) {
    return NextResponse.json({ error: 'No perteneces a este grupo' }, { status: 403 });
  }

  const members = await sql`
    SELECT
      gm.user_id,
      u.name,
      u.email,
      gm.role,
      gm.joined_at
    FROM group_members gm
    INNER JOIN users u ON u.id = gm.user_id
    WHERE gm.group_id = ${groupId}
    ORDER BY
      CASE WHEN gm.role = 'director' THEN 0 ELSE 1 END,
      u.name ASC
  `;

  return NextResponse.json({ members, myRole: membership.role });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const { groupId } = await context.params;

  const [actorMembership] = await sql`
    SELECT role FROM group_members
    WHERE group_id = ${groupId} AND user_id = ${user.id}
    LIMIT 1
  `;

  if (!actorMembership || actorMembership.role !== 'director') {
    return NextResponse.json(
      { error: 'Solo un director del grupo puede asignar roles' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = updateRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  }

  const { member_user_id, role } = parsed.data;

  // Evitar dejar al grupo sin ningún director
  if (role === 'musico') {
    const [target] = await sql`
      SELECT role FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${member_user_id}
      LIMIT 1
    `;
    if (target?.role === 'director') {
      const [dirCount] = await sql`
        SELECT COUNT(*)::int AS total FROM group_members
        WHERE group_id = ${groupId} AND role = 'director'
      `;
      if ((dirCount?.total ?? 0) <= 1) {
        return NextResponse.json(
          { error: 'El grupo debe tener al menos un director' },
          { status: 400 }
        );
      }
    }
  }

  await sql`
    UPDATE group_members
    SET role = ${role}
    WHERE group_id = ${groupId} AND user_id = ${member_user_id}
  `;

  return NextResponse.json({ ok: true });
}