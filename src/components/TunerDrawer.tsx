'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { UniversalTuner } from '@/components/UniversalTuner';

interface TunerDrawerProps {
  variant?: 'light' | 'dark';
}

export function TunerDrawer({ variant = 'light' }: TunerDrawerProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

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

  const triggerStyle: React.CSSProperties =
    variant === 'dark'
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
        backgroundColor: 'rgba(2, 6, 23, 0.78)',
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
          backgroundColor: '#090d16',
          border: '1px solid #1e293b',
          borderRadius: '20px',
          padding: '18px',
          boxShadow: '0 25px 70px rgba(0, 0, 0, 0.65)',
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
              color: '#818cf8',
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
              backgroundColor: '#1e293b',
              color: '#e2e8f0',
              border: '1px solid #334155',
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

        <UniversalTuner />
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