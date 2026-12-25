import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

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
      const role = await getGroupMemberRole(groupId, user.id);
      if (!role) {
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
      const memberships = await sql`
        SELECT group_id, role
        FROM group_members
        WHERE user_id = ${user.id}
        ORDER BY joined_at ASC
      `;
      const allowed = memberships.find((m) =>
        hasGroupPermission(String(m.role) as never, 'create_edit_templates')
      );
      targetGroupId = allowed?.group_id;
    }

    if (!targetGroupId) {
      return NextResponse.json(
        { error: 'No tienes permiso para crear eventos/setlists en ningún grupo' },
        { status: 403 }
      );
    }

    const role = await getGroupMemberRole(targetGroupId, user.id);
    if (!role || !hasGroupPermission(role, 'create_edit_templates')) {
      return NextResponse.json(
        { error: 'No tienes permiso para crear eventos/setlists en este grupo' },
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