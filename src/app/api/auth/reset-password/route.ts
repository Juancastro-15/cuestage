import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { SESSION_COOKIE_NAME } from '@/lib/auth';

const resetSchema = z.object({
  token: z.string().min(16, 'Token inválido'),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .max(128),
});

function hashToken(rawToken: string) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = resetSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
        { status: 400 }
      );
    }

    const { token, password } = parsed.data;
    const tokenHash = hashToken(token);

    const rows = await sql`
      SELECT id, user_id, expires_at, used_at
      FROM password_reset_tokens
      WHERE token_hash = ${tokenHash}
      LIMIT 1
    `;

    const record = rows[0];
    const isExpired = !record || new Date(record.expires_at) < new Date();
    const isUsed = Boolean(record?.used_at);

    if (!record || isExpired || isUsed) {
      return NextResponse.json(
        { error: 'El enlace de recuperación es inválido o ya expiró.' },
        { status: 400 }
      );
    }

    const passwordHash = hashPassword(password);

    await sql`
      UPDATE users
      SET password_hash = ${passwordHash}
      WHERE id = ${record.user_id}
    `;

    await sql`
      UPDATE password_reset_tokens
      SET used_at = NOW()
      WHERE id = ${record.id}
    `;

    const res = NextResponse.json(
      { message: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' },
      { status: 200 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });

    return res;
  } catch (err) {
    console.error('reset-password error:', err);
    return NextResponse.json(
      { error: 'No se pudo restablecer la contraseña.' },
      { status: 500 }
    );
  }
}