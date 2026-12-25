import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyPassword,
  type UserRole,
} from '@/lib/auth';
import { acceptPendingInvitationsForUser } from '@/lib/group-auth';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Ingresa un correo y contraseña válidos' },
        { status: 400 }
      );
    }

    const emailNormalized = parsed.data.email.trim().toLowerCase();
    const [user] = await sql`
      SELECT id, name, email, password_hash, role, username, phone, avatar_url
      FROM users
      WHERE LOWER(email) = ${emailNormalized}
      LIMIT 1
    `;

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return NextResponse.json(
        { error: 'Credenciales incorrectas' },
        { status: 401 }
      );
    }

    const acceptedInvitations = await acceptPendingInvitationsForUser({
      userId: String(user.id),
      email: String(user.email),
      username: user.username ? String(user.username) : null,
    });

    const role = (user.role === 'director' ? 'director' : 'musico') as UserRole;
    const sessionUser = {
      id: String(user.id),
      name: String(user.name),
      email: String(user.email),
      role,
      username: user.username ? String(user.username) : null,
      phone: user.phone ? String(user.phone) : null,
      avatar_url: user.avatar_url ? String(user.avatar_url) : null,
    };

    const token = createSessionToken({
      id: sessionUser.id,
      name: sessionUser.name,
      email: sessionUser.email,
      role: sessionUser.role,
    });

    const res = NextResponse.json(
      { user: sessionUser, accepted_invitations: acceptedInvitations },
      { status: 200 }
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
    console.error('POST /api/auth/login:', error);
    return NextResponse.json({ error: 'Error al iniciar sesión' }, { status: 500 });
  }
}