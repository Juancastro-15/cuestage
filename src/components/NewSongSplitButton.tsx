'use client';

import React, { useEffect, useRef, useState } from 'react';

interface NewSongSplitButtonProps {
  disabled?: boolean;
  isDark?: boolean;
  onAddManual: () => void;
  onImportChordProFile: (file: File) => void;
  onImportPdfFile: (file: File) => void;
  onNotifyUnavailable?: (source: string) => void;
}

export function NewSongSplitButton({
  disabled = false,
  isDark = false,
  onAddManual,
  onImportChordProFile,
  onImportPdfFile,
  onNotifyUnavailable,
}: NewSongSplitButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const menuBg = isDark ? '#111827' : '#ffffff';
  const menuBorder = isDark ? '#1f2937' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#475569';
  const textMuted = isDark ? '#64748b' : '#94a3b8';

  const menuItemStyle: React.CSSProperties = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '10px 14px',
    background: 'transparent',
    border: 'none',
    color: textPrimary,
    fontSize: '14px',
    fontWeight: 500,
    textAlign: 'left',
    cursor: 'pointer',
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".cho,.chordpro,.pro,.txt,text/plain"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onImportChordProFile(file);
        }}
      />

      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onImportPdfFile(file);
        }}
      />

      <div
        style={{
          display: 'inline-flex',
          borderRadius: '999px',
          overflow: 'hidden',
          backgroundColor: '#0284c7',
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setOpen(false);
            onAddManual();
          }}
          style={{
            background: 'transparent',
            color: '#ffffff',
            border: 'none',
            padding: '9px 14px 9px 16px',
            fontWeight: 700,
            fontSize: '13px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span>+</span>
          <span>Nueva canción</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          aria-label="Más opciones para nueva canción"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          style={{
            background: 'transparent',
            color: '#ffffff',
            border: 'none',
            borderLeft: '1px solid rgba(255,255,255,0.35)',
            padding: '9px 12px',
            fontWeight: 700,
            fontSize: '13px',
            cursor: disabled ? 'not-allowed' : 'pointer',
          }}
        >
          ▾
        </button>
      </div>

      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            minWidth: '235px',
            backgroundColor: menuBg,
            border: `1px solid ${menuBorder}`,
            borderRadius: '14px',
            boxShadow: '0 14px 34px rgba(15, 23, 42, 0.22)',
            padding: '6px 0',
            zIndex: 60,
          }}
        >
          <button
            type="button"
            role="menuitem"
            style={menuItemStyle}
            onClick={() => {
              setOpen(false);
              onAddManual();
            }}
          >
            <span>+</span>
            <span>Añadir canción</span>
          </button>

          <div style={{ height: '1px', backgroundColor: menuBorder, margin: '4px 0' }} />

          <div
            style={{
              padding: '6px 14px 4px',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: textSecondary,
            }}
          >
            IMPORTAR DESDE
          </div>

          <button
            type="button"
            role="menuitem"
            style={menuItemStyle}
            onClick={() => {
              setOpen(false);
              pdfInputRef.current?.click();
            }}
          >
            <span style={{ width: '16px', textAlign: 'center', fontSize: '12px' }}>📄</span>
            <span>PDF</span>
          </button>

          {(['Planning Center', 'OnSong'] as const).map((src) => (
            <button
              key={src}
              type="button"
              role="menuitem"
              style={{ ...menuItemStyle, color: textSecondary }}
              onClick={() => {
                setOpen(false);
                onNotifyUnavailable?.(`Importar desde ${src} estará disponible pronto.`);
              }}
            >
              <span style={{ width: '16px', textAlign: 'center', fontSize: '12px' }}>•</span>
              <span style={{ flex: 1 }}>{src}</span>
              <span style={{ fontSize: '11px', color: textMuted }}>Pronto</span>
            </button>
          ))}

          <button
            type="button"
            role="menuitem"
            style={menuItemStyle}
            onClick={() => {
              setOpen(false);
              fileInputRef.current?.click();
            }}
          >
            <span style={{ width: '16px', textAlign: 'center', fontSize: '12px' }}>♪</span>
            <span>Archivos ChordPro</span>
          </button>
        </div>
      )}
    </div>
  );
}