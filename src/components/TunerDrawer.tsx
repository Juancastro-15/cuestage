'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { UniversalTuner } from '@/components/UniversalTuner';

type TunerThemeMode = 'light' | 'dark' | 'system';

interface TunerDrawerProps {
  variant?: 'light' | 'dark';
  theme?: TunerThemeMode;
  forceDark?: boolean;
}

function useResolvedTheme(theme: TunerThemeMode, forceDark?: boolean): 'light' | 'dark' {
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    if (forceDark || theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemTheme(mq.matches ? 'dark' : 'light');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [theme, forceDark]);

  if (forceDark) return 'dark';
  if (theme === 'system') return systemTheme;
  return theme;
}

export function TunerDrawer({ variant, theme, forceDark }: TunerDrawerProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const effectiveMode: TunerThemeMode = theme ?? variant ?? 'system';
  const resolvedTheme = useResolvedTheme(effectiveMode, forceDark);
  const isDark = resolvedTheme === 'dark';

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const triggerStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: '#18181b',
        color: '#fde047',
        border: '1px solid #3f3f46',
        padding: '10px 14px',
        borderRadius: '10px',
        cursor: 'pointer',
        fontWeight: 700,
        fontSize: '13px',
        lineHeight: 1.2,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        whiteSpace: 'nowrap',
      }
    : {
        backgroundColor: '#f0fdf4',
        color: '#166534',
        border: '1px solid #bbf7d0',
        padding: '10px 14px',
        borderRadius: '9px',
        cursor: 'pointer',
        fontWeight: 700,
        fontSize: '13px',
        lineHeight: 1.2,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        whiteSpace: 'nowrap',
      };

  const modalContent = open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Afinador universal"
      onClick={() => setOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        colorScheme: resolvedTheme,
        backgroundColor: isDark ? 'rgba(2, 6, 23, 0.78)' : 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '640px',
          backgroundColor: isDark ? '#090d16' : '#f8fafc',
          border: isDark ? '1px solid #1e293b' : '1px solid #e2e8f0',
          borderRadius: '20px',
          padding: '18px',
          boxShadow: isDark
            ? '0 25px 70px rgba(0, 0, 0, 0.65)'
            : '0 24px 60px rgba(15, 23, 42, 0.18)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <Link
            href="/tuner"
            style={{
              color: isDark ? '#818cf8' : '#4f46e5',
              fontSize: '13px',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Abrir pantalla completa →
          </Link>

          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              backgroundColor: isDark ? '#1e293b' : '#ffffff',
              color: isDark ? '#e2e8f0' : '#0f172a',
              border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cerrar
          </button>
        </div>

        <UniversalTuner theme={resolvedTheme} />
      </div>
    </div>
  ) : null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={triggerStyle}>
        Afinador
      </button>
      {mounted && modalContent ? createPortal(modalContent, document.body) : null}
    </>
  );
}