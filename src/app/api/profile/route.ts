import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const patchProfileSchema = z.object({
  username: z.string().trim().max(60).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  avatar_url: z.string().trim().max(2_200_000).nullable().optional(),
});

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const [user] = await sql`
    SELECT id, name, email, role, username, phone, avatar_url, created_at
    FROM users
    WHERE id = ${session.id}
    LIMIT 1
  `;

  if (!user) {
    return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  }

  return NextResponse.json({ user });
}

export async function PATCH(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = patchProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Datos de perfil inválidos' },
      { status: 400 }
    );
  }

  const username = parsed.data.username ? parsed.data.username : null;
  const phone = parsed.data.phone ? parsed.data.phone : null;
  const avatarUrl = parsed.data.avatar_url ? parsed.data.avatar_url : null;

  try {
    const [updated] = await sql`
      UPDATE users
      SET username = ${username},
          phone = ${phone},
          avatar_url = ${avatarUrl}
      WHERE id = ${session.id}
      RETURNING id, name, email, role, username, phone, avatar_url, created_at
    `;

    return NextResponse.json({ user: updated });
  } catch (error: unknown) {
    const pgErr = error as { code?: string; cause?: { code?: string } };
    const code = pgErr?.code ?? pgErr?.cause?.code;
    if (code === '23505') {
      return NextResponse.json(
        { error: 'Ese nombre de usuario ya está en uso' },
        { status: 409 }
      );
    }
    console.error('PATCH /api/profile:', error);
    return NextResponse.json(
      { error: 'No se pudo actualizar el perfil' },
      { status: 500 }
    );
  }
}