import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Nombre de grupo muy corto').max(120),
});

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const groups = await sql`
      SELECT
        g.id,
        g.name,
        g.invite_code,
        g.created_by,
        gm.role AS my_role,
        (
          SELECT COUNT(*)::int
          FROM group_members gm2
          WHERE gm2.group_id = g.id
        ) AS member_count
      FROM groups g
      INNER JOIN group_members gm
        ON gm.group_id = g.id AND gm.user_id = ${user.id}
      ORDER BY g.created_at ASC
    `;

    return NextResponse.json({ groups });
  } catch (error) {
    console.error('GET /api/groups:', error);
    return NextResponse.json({ error: 'Error al cargar grupos' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = createGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Nombre inválido' },
        { status: 400 }
      );
    }

    const inviteCode = `CUE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const [group] = await sql`
      INSERT INTO groups (name, invite_code, created_by)
      VALUES (${parsed.data.name}, ${inviteCode}, ${user.id})
      RETURNING id, name, invite_code, created_by
    `;

    await sql`
      INSERT INTO group_members (group_id, user_id, role)
      VALUES (${group.id}, ${user.id}, 'propietario')
    `;

    return NextResponse.json(
      { group: { ...group, my_role: 'propietario', member_count: 1 } },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/groups:', error);
    return NextResponse.json({ error: 'No se pudo crear el grupo' }, { status: 500 });
  }
}