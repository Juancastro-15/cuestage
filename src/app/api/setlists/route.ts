import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const createSetlistSchema = z.object({
  name: z.string().min(1).max(160),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().nullable().optional(),
  group_id: z.string().uuid().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const groupId = request.nextUrl.searchParams.get('groupId');

    if (groupId) {
      const [member] = await sql`
        SELECT role FROM group_members
        WHERE group_id = ${groupId} AND user_id = ${user.id}
        LIMIT 1
      `;
      if (!member) {
        return NextResponse.json(
          { error: 'No perteneces a este grupo' },
          { status: 403 }
        );
      }

      const setlists = await sql`
        SELECT
          s.*,
          COUNT(si.id)::int AS song_count
        FROM setlists s
        LEFT JOIN setlist_items si ON si.setlist_id = s.id
        WHERE s.group_id = ${groupId}
        GROUP BY s.id
        ORDER BY s.event_date DESC NULLS LAST, s.created_at DESC
      `;

      return NextResponse.json({ setlists });
    }

    const setlists = await sql`
      SELECT
        s.*,
        COUNT(si.id)::int AS song_count
      FROM setlists s
      INNER JOIN group_members gm
        ON gm.group_id = s.group_id AND gm.user_id = ${user.id}
      LEFT JOIN setlist_items si ON si.setlist_id = s.id
      GROUP BY s.id
      ORDER BY s.event_date DESC NULLS LAST, s.created_at DESC
    `;

    return NextResponse.json({ setlists });
  } catch (error) {
    console.error('GET /api/setlists:', error);
    return NextResponse.json({ error: 'Error al listar setlists' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createSetlistSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    let targetGroupId = d.group_id;

    if (!targetGroupId) {
      const [firstDirectorGroup] = await sql`
        SELECT group_id
        FROM group_members
        WHERE user_id = ${user.id} AND role = 'director'
        ORDER BY joined_at ASC
        LIMIT 1
      `;
      targetGroupId = firstDirectorGroup?.group_id;
    }

    if (!targetGroupId) {
      return NextResponse.json(
        { error: 'Debes pertenecer a un grupo como director para crear setlists' },
        { status: 403 }
      );
    }

    const [membership] = await sql`
      SELECT role FROM group_members
      WHERE group_id = ${targetGroupId} AND user_id = ${user.id}
      LIMIT 1
    `;

    if (!membership || membership.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director del grupo puede crear setlists' },
        { status: 403 }
      );
    }

    const [setlist] = await sql`
      INSERT INTO setlists (name, event_date, notes, group_id)
      VALUES (${d.name}, ${d.event_date ?? null}, ${d.notes ?? null}, ${targetGroupId})
      RETURNING *
    `;

    return NextResponse.json({ setlist }, { status: 201 });
  } catch (error) {
    console.error('POST /api/setlists:', error);
    return NextResponse.json({ error: 'Error al crear setlist' }, { status: 500 });
  }
}