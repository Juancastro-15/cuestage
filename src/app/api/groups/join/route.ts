import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const joinSchema = z.object({
  invite_code: z.string().trim().min(3).max(24),
});

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Código de invitación inválido' }, { status: 400 });
    }

    const codeUpper = parsed.data.invite_code.toUpperCase();
    const [group] = await sql`
      SELECT id, name, invite_code
      FROM groups
      WHERE UPPER(invite_code) = ${codeUpper}
      LIMIT 1
    `;

    if (!group) {
      return NextResponse.json(
        { error: 'No existe ningún grupo con ese código' },
        { status: 404 }
      );
    }

    await sql`
      INSERT INTO group_members (group_id, user_id, role)
      VALUES (${group.id}, ${user.id}, 'miembro')
      ON CONFLICT (group_id, user_id) DO NOTHING
    `;

    return NextResponse.json({ group }, { status: 200 });
  } catch (error) {
    console.error('POST /api/groups/join:', error);
    return NextResponse.json({ error: 'No se pudo unir al grupo' }, { status: 500 });
  }
}