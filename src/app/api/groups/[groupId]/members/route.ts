import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const patchGroupSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  rotate_invite_code: z.boolean().optional(),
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
      SELECT role FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;
    if (!membership) {
      return NextResponse.json({ error: 'No perteneces a este grupo' }, { status: 403 });
    }

    const [group] = await sql`
      SELECT id, name, invite_code, created_by
      FROM groups
      WHERE id = ${groupId}
      LIMIT 1
    `;
    if (!group) {
      return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ group, myRole: membership.role });
  } catch (error) {
    console.error('GET /api/groups/[groupId]:', error);
    return NextResponse.json({ error: 'Error al cargar grupo' }, { status: 500 });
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
      SELECT role FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;
    if (!actor || actor.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede modificar el grupo' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = patchGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [current] = await sql`
      SELECT id, name, invite_code
      FROM groups
      WHERE id = ${groupId}
      LIMIT 1
    `;
    if (!current) {
      return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 });
    }

    const nextName = parsed.data.name ?? current.name;
    const nextCode = parsed.data.rotate_invite_code
      ? `CUE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
      : current.invite_code;

    const [updated] = await sql`
      UPDATE groups
      SET name = ${nextName}, invite_code = ${nextCode}
      WHERE id = ${groupId}
      RETURNING id, name, invite_code
    `;

    return NextResponse.json({ group: updated });
  } catch (error) {
    console.error('PATCH /api/groups/[groupId]:', error);
    return NextResponse.json({ error: 'Error al actualizar el grupo' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;

    const [actor] = await sql`
      SELECT role FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;
    if (!actor || actor.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede eliminar el grupo' },
        { status: 403 }
      );
    }

    const [deleted] = await sql`
      DELETE FROM groups
      WHERE id = ${groupId}
      RETURNING id
    `;
    if (!deleted) {
      return NextResponse.json({ error: 'Grupo no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('DELETE /api/groups/[groupId]:', error);
    return NextResponse.json({ error: 'Error al eliminar el grupo' }, { status: 500 });
  }
}