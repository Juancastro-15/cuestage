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
import { acceptPendingInvitationsForUser } from '@/lib/group-auth';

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

function buildDefaultUsername(name: string, email: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  const prefix =
    base.length >= 4
      ? base.slice(0, 14)
      : email.split('@')[0].replace(/[^a-zA-Z0-9]/g, '').slice(0, 14) || 'usuario';
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${prefix}_${suffix}`.slice(0, 60);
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
    const defaultUsername = buildDefaultUsername(name, emailNormalized);

    const [createdUser] = await sql`
      INSERT INTO users (name, email, password_hash, role, username)
      VALUES (${name}, ${emailNormalized}, ${passwordHash}, 'musico', ${defaultUsername})
      RETURNING id, name, email, username, phone, avatar_url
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
      VALUES (${createdGroup.id}, ${createdUser.id}, 'propietario')
    `;

    const acceptedInvitations = await acceptPendingInvitationsForUser({
      userId: String(createdUser.id),
      email: String(createdUser.email),
      username: createdUser.username ? String(createdUser.username) : null,
    });

    const sessionUser = {
      id: String(createdUser.id),
      name: String(createdUser.name),
      email: String(createdUser.email),
      role: 'director' as UserRole,
      username: createdUser.username ? String(createdUser.username) : null,
      phone: createdUser.phone ? String(createdUser.phone) : null,
      avatar_url: createdUser.avatar_url ? String(createdUser.avatar_url) : null,
    };

    const token = createSessionToken({
      id: sessionUser.id,
      name: sessionUser.name,
      email: sessionUser.email,
      role: sessionUser.role,
    });

    const res = NextResponse.json(
      {
        user: sessionUser,
        defaultGroup: createdGroup,
        accepted_invitations: acceptedInvitations,
      },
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