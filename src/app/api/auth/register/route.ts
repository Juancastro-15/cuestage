import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  type UserRole,
} from '@/lib/auth';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'El nombre es muy corto').max(120),
  email: z.string().trim().email('Correo inválido').max(160),
  password: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres')
    .max(128),
});

function generateInviteCode(): string {
  return `CUE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Datos inválidos';
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    const name = parsed.data.name;
    const emailNormalized = parsed.data.email.toLowerCase();

    const existing = await sql`
      SELECT id FROM users WHERE LOWER(email) = ${emailNormalized} LIMIT 1
    `;

    if (existing.length > 0) {
      return NextResponse.json(
        { error: 'Ya existe una cuenta registrada con ese correo' },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(parsed.data.password);

    const [createdUser] = await sql`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (${name}, ${emailNormalized}, ${passwordHash}, 'musico')
      RETURNING id, name, email
    `;

    const defaultGroupName = `Grupo de ${name.split(' ')[0] || name}`;
    const inviteCode = generateInviteCode();

    const [createdGroup] = await sql`
      INSERT INTO groups (name, invite_code, created_by)
      VALUES (${defaultGroupName}, ${inviteCode}, ${createdUser.id})
      RETURNING id, name, invite_code
    `;

    await sql`
      INSERT INTO group_members (group_id, user_id, role)
      VALUES (${createdGroup.id}, ${createdUser.id}, 'director')
    `;

    const sessionUser = {
      id: String(createdUser.id),
      name: String(createdUser.name),
      email: String(createdUser.email),
      role: 'director' as UserRole,
    };

    const token = createSessionToken(sessionUser);
    const res = NextResponse.json(
      { user: sessionUser, defaultGroup: createdGroup },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === 'production',
    });

    return res;
  } catch (error) {
    console.error('POST /api/auth/register:', error);
    return NextResponse.json(
      { error: 'No se pudo completar el registro' },
      { status: 500 }
    );
  }
}