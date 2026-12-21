import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const patchMemberSchema = z.object({
  member_user_id: z.string().min(1),
  role: z.enum(['director', 'musico']),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;

    const [membership] = await sql`
      SELECT role
      FROM group_members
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
        u.username,
        u.phone,
        u.avatar_url,
        gm.role,
        gm.joined_at
      FROM group_members gm
      INNER JOIN users u ON u.id = gm.user_id
      WHERE gm.group_id = ${groupId}
      ORDER BY gm.joined_at ASC
    `;

    return NextResponse.json({ members });
  } catch (error) {
    console.error('GET /api/groups/[groupId]/members:', error);
    return NextResponse.json({ error: 'Error al cargar miembros' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;

    const [actor] = await sql`
      SELECT role
      FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;
    if (!actor || actor.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede cambiar roles' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = patchMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [updated] = await sql`
      UPDATE group_members
      SET role = ${parsed.data.role}
      WHERE group_id = ${groupId} AND user_id = ${parsed.data.member_user_id}
      RETURNING user_id, role
    `;
    if (!updated) {
      return NextResponse.json({ error: 'Miembro no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ member: updated });
  } catch (error) {
    console.error('PATCH /api/groups/[groupId]/members:', error);
    return NextResponse.json({ error: 'Error al actualizar rol' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;
    const memberUserId = request.nextUrl.searchParams.get('memberUserId');
    if (!memberUserId) {
      return NextResponse.json({ error: 'Falta memberUserId' }, { status: 400 });
    }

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

    const [deleted] = await sql`
      DELETE FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${memberUserId}
      RETURNING user_id
    `;
    if (!deleted) {
      return NextResponse.json({ error: 'Miembro no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ removedUserId: deleted.user_id });
  } catch (error) {
    console.error('DELETE /api/groups/[groupId]/members:', error);
    return NextResponse.json({ error: 'Error al quitar miembro' }, { status: 500 });
  }
}