import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { hasGroupPermission, normalizeGroupRole } from '@/lib/group-permissions';

const createBlockSchema = z.object({
  reason: z.string().trim().max(150).optional(),
  allDay: z.boolean().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
});

async function getMembershipRole(groupId: string, userId: string) {
  const [row] = await sql`
    SELECT role
    FROM group_members
    WHERE group_id = ${groupId} AND user_id = ${userId}
    LIMIT 1
  `;
  return row ? normalizeGroupRole(String(row.role)) : null;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;
    const role = await getMembershipRole(groupId, session.id);
    if (!role) {
      return NextResponse.json({ error: 'Sin acceso al grupo' }, { status: 403 });
    }

    const blocks = await sql`
      SELECT
        b.id,
        b.group_id AS "groupId",
        b.user_id AS "userId",
        u.name AS "userName",
        b.reason,
        b.all_day AS "allDay",
        to_char(b.start_date, 'YYYY-MM-DD') AS "startDate",
        to_char(b.end_date, 'YYYY-MM-DD') AS "endDate",
        b.start_time AS "startTime",
        b.end_time AS "endTime"
      FROM availability_blocks b
      INNER JOIN users u ON u.id = b.user_id
      WHERE b.group_id = ${groupId}
      ORDER BY b.start_date ASC, b.created_at DESC
    `;

    return NextResponse.json({ blocks });
  } catch (error) {
    console.error('GET /api/groups/[groupId]/availability-blocks:', error);
    return NextResponse.json({ error: 'No se pudieron cargar los bloqueos' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;
    const role = await getMembershipRole(groupId, session.id);
    if (!role) {
      return NextResponse.json({ error: 'Sin acceso al grupo' }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    const parsed = createBlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos de bloqueo inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { startDate, endDate } = parsed.data;
    if (endDate < startDate) {
      return NextResponse.json({ error: 'Rango de fechas inválido' }, { status: 400 });
    }

    const reason = parsed.data.reason?.trim() || 'No disponible';
    const allDay = parsed.data.allDay !== false;
    const startTime = allDay ? null : (parsed.data.startTime ?? '08:00');
    const endTime = allDay ? null : (parsed.data.endTime ?? '12:00');

    if (!allDay && startTime && endTime && endTime <= startTime) {
      return NextResponse.json(
        { error: 'La hora de fin debe ser mayor que la hora de inicio' },
        { status: 400 }
      );
    }

    const [created] = await sql`
      INSERT INTO availability_blocks
        (group_id, user_id, reason, all_day, start_date, end_date, start_time, end_time)
      VALUES
        (${groupId}, ${session.id}, ${reason}, ${allDay}, ${startDate}::date, ${endDate}::date, ${startTime}, ${endTime})
      RETURNING
        id,
        group_id AS "groupId",
        user_id AS "userId",
        reason,
        all_day AS "allDay",
        to_char(start_date, 'YYYY-MM-DD') AS "startDate",
        to_char(end_date, 'YYYY-MM-DD') AS "endDate",
        start_time AS "startTime",
        end_time AS "endTime"
    `;

    return NextResponse.json({ block: { ...created, userName: session.name } }, { status: 201 });
  } catch (error) {
    console.error('POST /api/groups/[groupId]/availability-blocks:', error);
    return NextResponse.json({ error: 'No se pudo guardar el bloqueo' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;
    const role = await getMembershipRole(groupId, session.id);
    if (!role) {
      return NextResponse.json({ error: 'Sin acceso al grupo' }, { status: 403 });
    }

    const blockId = req.nextUrl.searchParams.get('blockId');
    if (!blockId) {
      return NextResponse.json({ error: 'Falta blockId' }, { status: 400 });
    }

    const [existing] = await sql`
      SELECT id, user_id
      FROM availability_blocks
      WHERE id = ${blockId} AND group_id = ${groupId}
      LIMIT 1
    `;

    if (!existing) {
      return NextResponse.json({ error: 'Bloqueo no encontrado' }, { status: 404 });
    }

    const canManageOthers = hasGroupPermission(role, 'remove_members') || role === 'administrador';
    if (existing.user_id !== session.id && !canManageOthers) {
      return NextResponse.json(
        { error: 'Sin permiso para eliminar este bloqueo' },
        { status: 403 }
      );
    }

    await sql`
      DELETE FROM availability_blocks
      WHERE id = ${blockId} AND group_id = ${groupId}
    `;

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/groups/[groupId]/availability-blocks:', error);
    return NextResponse.json({ error: 'No se pudo eliminar el bloqueo' }, { status: 500 });
  }
}