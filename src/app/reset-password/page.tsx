'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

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

function ResetPasswordCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!token) {
      setError('Falta el token de recuperación en el enlace.');
      return;
    }

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'No se pudo restablecer la contraseña.');
      } else {
        setMessage(
          data.message || 'Contraseña actualizada correctamente. Redirigiendo...'
        );
        setPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          router.push('/');
        }, 1800);
      }
    } catch {
      setError('Error de conexión. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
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
        CUESTAGE · NUEVA CLAVE
      </div>

      <h1
        style={{
          margin: '0 0 6px',
          fontSize: '26px',
          fontWeight: 800,
          color: '#0f172a',
        }}
      >
        Nueva contraseña
      </h1>
      <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: '14px' }}>
        Elige una contraseña segura para volver a tu cuenta.
      </p>

      {!token ? (
        <div
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            padding: '14px',
            borderRadius: '10px',
            fontSize: '13px',
          }}
        >
          <p style={{ margin: '0 0 8px' }}>
            Este enlace no contiene un código de recuperación válido.
          </p>
          <Link
            href="/forgot-password"
            style={{ fontWeight: 700, color: '#4f46e5', textDecoration: 'none' }}
          >
            Solicitar un nuevo enlace
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <div>
            <label
              htmlFor="password"
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '6px',
              }}
            >
              Nueva contraseña
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres"
              required
              autoComplete="new-password"
              style={inputStyle}
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '6px',
              }}
            >
              Confirmar contraseña
            </label>
            <input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repite la nueva contraseña"
              required
              autoComplete="new-password"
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
            {loading ? 'Guardando...' : 'Guardar nueva contraseña'}
          </button>
        </form>
      )}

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
  );
}

export default function ResetPasswordPage() {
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
      <Suspense
        fallback={
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '24px',
              color: '#475569',
            }}
          >
            Cargando...
          </div>
        }
      >
        <ResetPasswordCard />
      </Suspense>
    </main>
  );
}