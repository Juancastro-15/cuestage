import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser, hashPassword, type UserRole } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(6).max(128),
  role: z.enum(['director', 'musico']).default('musico'),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (!isLibraryReviewer(user.email)) {
      return NextResponse.json({ error: 'Sin permisos de administración' }, { status: 403 });
    }

    const q = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() || '';

    const users = q
      ? await sql`
          SELECT id, name, email, role, created_at
          FROM users
          WHERE LOWER(email) LIKE ${`%${q}%`} OR LOWER(name) LIKE ${`%${q}%`}
          ORDER BY created_at DESC
        `
      : await sql`
          SELECT id, name, email, role, created_at
          FROM users
          ORDER BY created_at DESC
        `;

    return NextResponse.json({
      users,
      total: users.length,
    });
  } catch (error) {
    console.error('GET /api/admin/users:', error);
    return NextResponse.json({ error: 'No se pudieron cargar los usuarios' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (!isLibraryReviewer(user.email)) {
      return NextResponse.json({ error: 'Sin permisos de administración' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const role: UserRole = parsed.data.role;

    const [existing] = await sql`
      SELECT id FROM users WHERE LOWER(email) = ${email} LIMIT 1
    `;
    if (existing) {
      return NextResponse.json({ error: 'Ese correo ya está registrado' }, { status: 409 });
    }

    const id = `usr-${crypto.randomUUID()}`;
    const passwordHash = hashPassword(parsed.data.password);

    const [created] = await sql`
      INSERT INTO users (id, name, email, password_hash, role)
      VALUES (${id}, ${parsed.data.name}, ${email}, ${passwordHash}, ${role})
      RETURNING id, name, email, role, created_at
    `;

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (error) {
    console.error('POST /api/admin/users:', error);
    return NextResponse.json({ error: 'No se pudo crear el usuario' }, { status: 500 });
  }
}