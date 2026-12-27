'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SubmittableSong {
  id: string;
  title: string;
  artist: string | null;
  original_key: string;
  bpm: number | null;
  time_signature: string;
  source_global_song_id?: string | null;
  library_status?: 'none' | 'pending' | 'approved' | 'rejected' | null;
  has_library_submission?: boolean;
}

export interface SubmitToLibraryResult {
  publishedImmediately?: boolean;
  submissionId?: string;
  globalSongId?: string;
}

interface SubmitToLibraryModalProps {
  groupId: string;
  song: SubmittableSong;
  theme?: 'light' | 'dark' | 'system';
  open?: boolean;
  canPublishDirectly?: boolean;
  onClose?: () => void;
  onSubmitted?: (result?: SubmitToLibraryResult) => Promise<void> | void;
}

export function SubmitToLibraryModal({
  groupId,
  song,
  theme = 'light',
  open: controlledOpen,
  canPublishDirectly = false,
  onClose,
  onSubmitted,
}: SubmitToLibraryModalProps) {
  const isControlled = typeof controlledOpen === 'boolean';
  const [internalOpen, setInternalOpen] = useState(false);
  const open = isControlled ? controlledOpen : internalOpen;

  const [mounted, setMounted] = useState(false);
  const [tagsText, setTagsText] = useState('adoracion, banda');
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const alreadyInLibrary =
    Boolean(song.source_global_song_id) ||
    Boolean(song.has_library_submission) ||
    song.library_status === 'pending' ||
    song.library_status === 'approved';

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const setOpenState = (next: boolean) => {
    clearCloseTimer();
    if (isControlled) {
      if (!next) onClose?.();
    } else {
      setInternalOpen(next);
    }
  };

  useEffect(() => {
    setMounted(true);
    return () => clearCloseTimer();
  }, []);

  useEffect(() => {
    if (!open) {
      clearCloseTimer();
      return;
    }
    setError(null);
    setSuccess(null);
    setRightsConfirmed(false);
    setTagsText('adoracion, banda');
  }, [open, song.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenState(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isControlled, onClose]);

  if (alreadyInLibrary) {
    return null;
  }

  const isDark = theme === 'dark';
  const palette = isDark
    ? {
        bg: '#0b1120',
        surface: '#0f172a',
        border: '#1e293b',
        text: '#f8fafc',
        muted: '#94a3b8',
      }
    : {
        bg: '#ffffff',
        surface: '#f8fafc',
        border: '#e2e8f0',
        text: '#0f172a',
        muted: '#64748b',
      };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!rightsConfirmed) {
      setError('Confirma que tienes permiso para compartir este arreglo antes de enviar.');
      return;
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    setSubmitting(true);
    try {
      const res = await fetch('/api/library/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupId,
          songId: song.id,
          tags,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo enviar el aporte');
      }

      const result: SubmitToLibraryResult = {
        publishedImmediately: Boolean(data.publishedImmediately),
        submissionId: typeof data.submissionId === 'string' ? data.submissionId : undefined,
        globalSongId: typeof data.globalSongId === 'string' ? data.globalSongId : undefined,
      };

      setSuccess(
        result.publishedImmediately
          ? 'Canción publicada de inmediato en la Biblioteca Global.'
          : 'Aporte enviado a revisión. Quedará visible al aprobarse.'
      );
      await onSubmitted?.(result);

      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setOpenState(false);
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar el aporte');
    } finally {
      setSubmitting(false);
    }
  };

  const submitLabel = canPublishDirectly ? 'Publicar en biblioteca' : 'Enviar a revisión';

  const modal = open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aportar canción a la biblioteca global"
      onClick={() => setOpenState(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        backgroundColor: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '500px',
          backgroundColor: palette.bg,
          color: palette.text,
          border: `1px solid ${palette.border}`,
          borderRadius: '18px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>
            Aportar a Biblioteca Global
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: palette.muted }}>
            Canción: <strong>{song.title}</strong> ({song.original_key}
            {song.bpm ? ` · ${song.bpm} BPM` : ''})
          </p>
        </div>

        <div
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '12px',
            lineHeight: 1.45,
          }}
        >
          <strong>Derechos y privacidad:</strong>{' '}
          {canPublishDirectly
            ? 'Tu rol permite publicar este arreglo directamente en la Biblioteca Global sin pasar por cola de revisión.'
            : 'Se enviará un snapshot del ChordPro sin datos privados ni señales internas de tu grupo para revisión. Confirma que cuentas con permiso para compartir este arreglo.'}
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
            Etiquetas (separadas por coma)
          </label>
          <input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="adoracion, banda, piano"
            style={{
              width: '100%',
              backgroundColor: palette.surface,
              color: palette.text,
              border: `1px solid ${palette.border}`,
              borderRadius: '9px',
              padding: '9px 12px',
              fontSize: '13px',
            }}
          />
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            fontSize: '12px',
            color: palette.muted,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={rightsConfirmed}
            onChange={(e) => setRightsConfirmed(e.target.checked)}
            style={{ marginTop: '2px' }}
          />
          <span>
            Confirmo que tengo permiso para compartir este arreglo y que no contiene información
            privada de mi grupo.
          </span>
        </label>

        {error && (
          <div style={{ color: '#dc2626', fontSize: '12px', fontWeight: 700 }}>{error}</div>
        )}
        {success && (
          <div style={{ color: '#15803d', fontSize: '12px', fontWeight: 700 }}>{success}</div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setOpenState(false)}
            style={{
              backgroundColor: palette.surface,
              color: palette.text,
              border: `1px solid ${palette.border}`,
              borderRadius: '9px',
              padding: '9px 14px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting || Boolean(success)}
            style={{
              backgroundColor: '#4f46e5',
              color: '#ffffff',
              border: 'none',
              borderRadius: '9px',
              padding: '9px 16px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: submitting || Boolean(success) ? 'not-allowed' : 'pointer',
            }}
          >
            {submitting ? 'Enviando...' : success ? 'Listo' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  ) : null;

  return (
    <>
      {!isControlled && (
        <button
          type="button"
          onClick={() => setOpenState(true)}
          style={{
            backgroundColor: '#eef2ff',
            color: '#3730a3',
            border: '1px solid #c7d2fe',
            padding: '7px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {submitLabel}
        </button>
      )}
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}