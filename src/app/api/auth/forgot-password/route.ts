import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';

const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
});

function hashToken(rawToken: string) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = forgotSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Ingresa un correo electrónico válido.' },
        { status: 400 }
      );
    }

    const { email } = parsed.data;
    const genericMessage =
      'Si el correo está registrado en CueStage, te enviaremos un enlace para restablecer tu contraseña.';

    const users = await sql`
      SELECT id, email FROM users WHERE LOWER(email) = ${email} LIMIT 1
    `;

    if (users.length === 0) {
      return NextResponse.json({ message: genericMessage }, { status: 200 });
    }

    const user = users[0];
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await sql`
      UPDATE password_reset_tokens
      SET used_at = NOW()
      WHERE user_id = ${user.id} AND used_at IS NULL
    `;

    await sql`
      INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
      VALUES (${user.id}, ${tokenHash}, ${expiresAt.toISOString()})
    `;

    const baseUrl =
  process.env.APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : new URL(req.url).origin);
const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

    console.log('[CueStage] Reset password link:', resetUrl);

    return NextResponse.json({ message: genericMessage }, { status: 200 });
  } catch (err) {
    console.error('forgot-password error:', err);
    return NextResponse.json(
      { error: 'No se pudo procesar la solicitud.' },
      { status: 500 }
    );
  }
}