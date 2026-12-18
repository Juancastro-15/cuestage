import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(180).optional(),
  role: z.enum(['director', 'musico']).optional(),
  password: z.string().min(6).max(128).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (!isLibraryReviewer(user.email)) {
      return NextResponse.json({ error: 'Sin permisos de administración' }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [current] = await sql`
      SELECT id, name, email, role FROM users WHERE id = ${id} LIMIT 1
    `;
    if (!current) {
      return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
    }

    const nextName = parsed.data.name ?? current.name;
    const nextEmail = parsed.data.email ? parsed.data.email.toLowerCase() : current.email;
    const nextRole = parsed.data.role ?? current.role;

    if (nextEmail !== current.email.toLowerCase()) {
      const [dup] = await sql`
        SELECT id FROM users WHERE LOWER(email) = ${nextEmail} AND id <> ${id} LIMIT 1
      `;
      if (dup) {
        return NextResponse.json({ error: 'Ese correo ya está en uso' }, { status: 409 });
      }
    }

    const [updated] = parsed.data.password
      ? await sql`
          UPDATE users
          SET
            name = ${nextName},
            email = ${nextEmail},
            role = ${nextRole},
            password_hash = ${hashPassword(parsed.data.password)}
          WHERE id = ${id}
          RETURNING id, name, email, role, created_at
        `
      : await sql`
          UPDATE users
          SET
            name = ${nextName},
            email = ${nextEmail},
            role = ${nextRole}
          WHERE id = ${id}
          RETURNING id, name, email, role, created_at
        `;

    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/admin/users/[id]:', error);
    return NextResponse.json({ error: 'No se pudo actualizar el usuario' }, { status: 500 });
  }
}