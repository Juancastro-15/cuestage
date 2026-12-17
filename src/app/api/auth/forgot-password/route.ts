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

async function sendResetEmail({
  to,
  resetUrl,
}: {
  to: string;
  resetUrl: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'CueStage <onboarding@resend.dev>';

  if (!apiKey) {
    console.warn('[CueStage] RESEND_API_KEY no configurada. Enlace:', resetUrl);
    return;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Restablece tu contraseña en CueStage',
      text: [
        'Recuperar contraseña · CueStage',
        '',
        'Recibimos una solicitud para restablecer la contraseña de tu cuenta en CueStage.',
        'Abre este enlace para crear una nueva contraseña (vence en 30 minutos y es de un solo uso):',
        resetUrl,
        '',
        'Si tú no solicitaste este cambio, puedes ignorar este correo.',
      ].join('\n'),
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #0f172a;">
          <h2 style="margin-bottom: 12px;">Recuperar contraseña · CueStage</h2>
          <p style="line-height: 1.5; color: #334155;">
            Recibimos una solicitud para restablecer la contraseña de tu cuenta en CueStage.
          </p>
          <p style="margin: 24px 0;">
            <a
              href="${resetUrl}"
              target="_blank"
              rel="noopener noreferrer"
              style="background-color: #4f46e5; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;"
            >
              Crear nueva contraseña
            </a>
          </p>
          <p style="font-size: 12px; line-height: 1.5; color: #64748b; word-break: break-all;">
            Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
            <a
              href="${resetUrl}"
              target="_blank"
              rel="noopener noreferrer"
              style="color: #4f46e5; text-decoration: underline;"
            >
              ${resetUrl}
            </a>
          </p>
          <p style="font-size: 13px; line-height: 1.5; color: #64748b;">
            Este enlace vence en 30 minutos y solo se puede usar una vez. Si tú no solicitaste este cambio, puedes ignorar este correo.
          </p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const details = await res.text();
    throw new Error(`Error enviando correo con Resend: ${details}`);
  }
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

    const rawBaseUrl =
      process.env.APP_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : new URL(req.url).origin);
    const baseUrl = rawBaseUrl.replace(/\/+$/, '');
    const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

    await sendResetEmail({
      to: String(user.email),
      resetUrl,
    });

    return NextResponse.json({ message: genericMessage }, { status: 200 });
  } catch (err) {
    console.error('forgot-password error:', err);
    return NextResponse.json(
      { error: 'No se pudo procesar la solicitud.' },
      { status: 500 }
    );
  }
}