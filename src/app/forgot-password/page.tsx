'use client';

import React, { useState } from 'react';
import Link from 'next/link';

const inputStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  padding: '10px 12px',
  borderRadius: '10px',
  backgroundColor: '#f8fafc',
  color: '#0f172a',
  border: '1px solid #cbd5e1',
  fontSize: '14px',
  boxSizing: 'border-box',
};

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    setError(null);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'No se pudo enviar la solicitud.');
      } else {
        setMessage(
          data.message ||
            'Si el correo está registrado en CueStage, te enviaremos un enlace para restablecer tu contraseña.'
        );
        setEmail('');
      }
    } catch {
      setError('Error de conexión. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background:
          'radial-gradient(circle at top, rgba(79, 70, 229, 0.08), transparent 60%), #f1f5f9',
        color: '#0f172a',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '28px',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.08)',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '0.1em',
            color: '#4338ca',
            backgroundColor: '#eef2ff',
            border: '1px solid #c7d2fe',
            padding: '4px 10px',
            borderRadius: '999px',
            marginBottom: '12px',
          }}
        >
          CUESTAGE · RECUPERACIÓN
        </div>

        <h1
          style={{
            margin: '0 0 6px',
            fontSize: '26px',
            fontWeight: 800,
            color: '#0f172a',
          }}
        >
          Recuperar contraseña
        </h1>
        <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: '14px' }}>
          Escribe tu correo y te enviaremos un enlace para crear una nueva contraseña.
        </p>

        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <div>
            <label
              htmlFor="email"
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '6px',
              }}
            >
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              required
              autoComplete="email"
              style={inputStyle}
            />
          </div>

          {error && (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '10px 12px',
                borderRadius: '8px',
                fontSize: '13px',
              }}
            >
              {error}
            </div>
          )}

          {message && (
            <div
              style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#065f46',
                padding: '10px 12px',
                borderRadius: '8px',
                fontSize: '13px',
              }}
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: '4px',
              backgroundColor: '#4f46e5',
              color: '#ffffff',
              border: 'none',
              padding: '12px 16px',
              borderRadius: '10px',
              fontWeight: 800,
              fontSize: '15px',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? 'Enviando...' : 'Enviar enlace de recuperación'}
          </button>
        </form>

        <div
          style={{
            marginTop: '20px',
            paddingTop: '14px',
            borderTop: '1px solid #e2e8f0',
            textAlign: 'center',
          }}
        >
          <Link
            href="/"
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: '#4f46e5',
              textDecoration: 'none',
            }}
          >
            Volver a iniciar sesión
          </Link>
        </div>
      </div>
    </main>
  );
}