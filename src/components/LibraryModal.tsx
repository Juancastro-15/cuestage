'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

export interface GlobalSongItem {
  id: string;
  title: string;
  artist: string | null;
  original_key: string;
  bpm: number | null;
  time_signature: string;
  tags: string[];
  content_chordpro: string;
  general_notes: string | null;
  already_in_group?: boolean;
}

interface SubmissionItem {
  id: string;
  title: string;
  artist: string | null;
  original_key: string;
  bpm: number | null;
  status: 'pending' | 'approved' | 'rejected';
  review_notes: string | null;
  created_at: string;
}

interface SetlistOption {
  id: string;
  name: string;
  service_date?: string | null;
}

interface LibraryModalProps {
  groupId: string;
  isDirector: boolean;
  setlists?: SetlistOption[];
  activeSetlistId?: string | null;
  theme?: 'light' | 'dark' | 'system';
  onAdopted?: (result: { alreadyExisted: boolean; addedToSetlist: boolean }) => Promise<void> | void;
}

const KEYS = ['', 'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const TAGS = ['', 'adoracion', 'jubilo', 'himno', 'suave', 'banda', 'piano'];

export function LibraryModal({
  groupId,
  isDirector,
  setlists = [],
  activeSetlistId = null,
  theme = 'system',
  onAdopted,
}: LibraryModalProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [systemDark, setSystemDark] = useState(false);
  const [tab, setTab] = useState<'explore' | 'submissions'>('explore');

  const [songs, setSongs] = useState<GlobalSongItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  const [q, setQ] = useState('');
  const [keyFilter, setKeyFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [sortBy, setSortBy] = useState<'title_asc' | 'bpm_asc' | 'bpm_desc'>('title_asc');
  const [listMode, setListMode] = useState<'cards' | 'table'>('cards');

  const [selectedSong, setSelectedSong] = useState<GlobalSongItem | null>(null);
  const [targetSetlistId, setTargetSetlistId] = useState<string>(activeSetlistId ?? '');
  const [targetKey, setTargetKey] = useState<string>('');
  const [bpmOverride, setBpmOverride] = useState<string>('');
  const [directorCues, setDirectorCues] = useState<string>('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemDark(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [theme]);

  useEffect(() => {
    if (activeSetlistId) {
      setTargetSetlistId(activeSetlistId);
    }
  }, [activeSetlistId]);

  const isDark = theme === 'system' ? systemDark : theme === 'dark';

  const palette = isDark
    ? {
        btnBg: '#1e1b4b',
        btnText: '#c7d2fe',
        btnBorder: '#4338ca',
        backdrop: 'rgba(2, 6, 23, 0.78)',
        modalBg: '#0b1120',
        surface: '#0f172a',
        border: '#1e293b',
        inputBorder: '#334155',
        text: '#f8fafc',
        muted: '#94a3b8',
        accent: '#4f46e5',
        accentSoft: 'rgba(79, 70, 229, 0.18)',
        okBg: 'rgba(16, 185, 129, 0.16)',
        okText: '#6ee7b7',
        errText: '#f87171',
      }
    : {
        btnBg: '#f5f3ff',
        btnText: '#5b21b6',
        btnBorder: '#ddd6fe',
        backdrop: 'rgba(15, 23, 42, 0.45)',
        modalBg: '#ffffff',
        surface: '#f8fafc',
        border: '#e2e8f0',
        inputBorder: '#cbd5e1',
        text: '#0f172a',
        muted: '#64748b',
        accent: '#4f46e5',
        accentSoft: '#eef2ff',
        okBg: '#dcfce7',
        okText: '#166534',
        errText: '#dc2626',
      };

  const sortedSongs = useMemo(() => {
    const copy = [...songs];
    if (sortBy === 'bpm_asc') {
      return copy.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));
    }
    if (sortBy === 'bpm_desc') {
      return copy.sort((a, b) => (b.bpm ?? -1) - (a.bpm ?? -1));
    }
    return copy.sort((a, b) => a.title.localeCompare(b.title, 'es'));
  }, [songs, sortBy]);

  const fetchLibrary = async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (keyFilter) params.set('key', keyFilter);
      if (tagFilter) params.set('tag', tagFilter);
      if (groupId) params.set('groupId', groupId);

      const res = await fetch(`/api/library?${params.toString()}`, { signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo cargar la biblioteca');

      const list: GlobalSongItem[] = data.songs ?? [];
      setSongs(list);
      if (list.length > 0) {
        setSelectedSong((curr) => list.find((s) => s.id === curr?.id) ?? list[0]);
      } else {
        setSelectedSong(null);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Error al cargar biblioteca');
    } finally {
      setLoading(false);
    }
  };

  const fetchSubmissions = async () => {
    if (!groupId) return;
    setLoadingSubmissions(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/library/submissions?groupId=${encodeURIComponent(groupId)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudieron cargar los aportes');
      setSubmissions(data.submissions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar aportes');
    } finally {
      setLoadingSubmissions(false);
    }
  };

  useEffect(() => {
    if (!open || tab !== 'explore') return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetchLibrary(controller.signal);
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, q, keyFilter, tagFilter, groupId]);

  useEffect(() => {
    if (!open || tab !== 'submissions') return;
    void fetchSubmissions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, groupId]);

  useEffect(() => {
    if (!selectedSong) return;
    setTargetKey(selectedSong.original_key);
    setBpmOverride(selectedSong.bpm ? String(selectedSong.bpm) : '');
    setDirectorCues('');
  }, [selectedSong]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleAdopt = async (song: GlobalSongItem, includeSetlist: boolean) => {
    if (!isDirector) return;
    setSubmittingId(song.id);
    setFeedback(null);
    setError(null);

    try {
      const parsedBpm = bpmOverride.trim() ? Number(bpmOverride.trim()) : null;
      const res = await fetch(`/api/library/${song.id}/adopt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupId,
          setlistId: includeSetlist && targetSetlistId ? targetSetlistId : null,
          targetKey: includeSetlist ? targetKey || song.original_key : null,
          bpmOverride:
            includeSetlist && parsedBpm && Number.isFinite(parsedBpm) ? parsedBpm : null,
          directorCues: includeSetlist ? directorCues.trim() || null : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo copiar la canción');

      setSongs((prev) =>
        prev.map((item) => (item.id === song.id ? { ...item, already_in_group: true } : item))
      );
      setFeedback(
        includeSetlist && data.setlistItem
          ? `"${song.title}" copiada al grupo y añadida al setlist.`
          : data.alreadyExisted
            ? `"${song.title}" ya existía en tu grupo.`
            : `"${song.title}" copiada al repertorio de tu grupo.`
      );

      await onAdopted?.({
        alreadyExisted: Boolean(data.alreadyExisted),
        addedToSetlist: Boolean(data.setlistItem),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al adoptar canción');
    } finally {
      setSubmittingId(null);
    }
  };

  const renderStatusBadge = (status: SubmissionItem['status']) => {
    if (status === 'approved') {
      return {
        label: 'Aprobado',
        bg: isDark ? 'rgba(16, 185, 129, 0.18)' : '#dcfce7',
        color: isDark ? '#6ee7b7' : '#166534',
      };
    }
    if (status === 'rejected') {
      return {
        label: 'Rechazado',
        bg: isDark ? 'rgba(239, 68, 68, 0.18)' : '#fee2e2',
        color: isDark ? '#fca5a5' : '#991b1b',
      };
    }
    return {
      label: 'Pendiente',
      bg: isDark ? 'rgba(245, 158, 11, 0.18)' : '#fef3c7',
      color: isDark ? '#fcd34d' : '#92400e',
    };
  };

  const modalContent = open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biblioteca global de canciones"
      onClick={() => setOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: palette.backdrop,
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
          maxWidth: '980px',
          maxHeight: '88vh',
          backgroundColor: palette.modalBg,
          color: palette.text,
          border: `1px solid ${palette.border}`,
          borderRadius: '20px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          overflow: 'hidden',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 800 }}>Biblioteca Global</h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: palette.muted }}>
              Repertorio base para todas las cuentas. Al usarla se clona a tu grupo sin alterar el original.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              backgroundColor: palette.surface,
              color: palette.text,
              border: `1px solid ${palette.inputBorder}`,
              borderRadius: '9px',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cerrar
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setTab('explore');
              }}
              style={{
                backgroundColor: tab === 'explore' ? palette.accent : palette.surface,
                color: tab === 'explore' ? '#ffffff' : palette.text,
                border: `1px solid ${tab === 'explore' ? palette.accent : palette.border}`,
                borderRadius: '9px',
                padding: '7px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Explorar ({sortedSongs.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setTab('submissions');
              }}
              style={{
                backgroundColor: tab === 'submissions' ? palette.accent : palette.surface,
                color: tab === 'submissions' ? '#ffffff' : palette.text,
                border: `1px solid ${tab === 'submissions' ? palette.accent : palette.border}`,
                borderRadius: '9px',
                padding: '7px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Mis aportes
            </button>
          </div>

          {tab === 'explore' && (
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setListMode('cards')}
                style={{
                  backgroundColor: listMode === 'cards' ? palette.accentSoft : palette.surface,
                  color: listMode === 'cards' ? palette.text : palette.muted,
                  border: `1px solid ${listMode === 'cards' ? palette.accent : palette.border}`,
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Tarjetas
              </button>
              <button
                type="button"
                onClick={() => setListMode('table')}
                style={{
                  backgroundColor: listMode === 'table' ? palette.accentSoft : palette.surface,
                  color: listMode === 'table' ? palette.text : palette.muted,
                  border: `1px solid ${listMode === 'table' ? palette.accent : palette.border}`,
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Tabla
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div
            style={{
              backgroundColor: palette.okBg,
              color: palette.okText,
              borderRadius: '10px',
              padding: '9px 12px',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {feedback}
          </div>
        )}

        {error && (
          <div style={{ color: palette.errText, fontSize: '13px', fontWeight: 600 }}>
            {error}
          </div>
        )}

        {tab === 'explore' ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 125px 145px 155px', gap: '10px' }}>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar por título o artista..."
                style={{
                  backgroundColor: palette.surface,
                  color: palette.text,
                  border: `1px solid ${palette.inputBorder}`,
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '13px',
                }}
              />
              <select
                value={keyFilter}
                onChange={(e) => setKeyFilter(e.target.value)}
                style={{
                  backgroundColor: palette.surface,
                  color: palette.text,
                  border: `1px solid ${palette.inputBorder}`,
                  borderRadius: '10px',
                  padding: '9px 10px',
                  fontSize: '13px',
                }}
              >
                <option value="">Tono: Todos</option>
                {KEYS.filter(Boolean).map((k) => (
                  <option key={k} value={k}>
                    Tono {k}
                  </option>
                ))}
              </select>
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                style={{
                  backgroundColor: palette.surface,
                  color: palette.text,
                  border: `1px solid ${palette.inputBorder}`,
                  borderRadius: '10px',
                  padding: '9px 10px',
                  fontSize: '13px',
                }}
              >
                <option value="">Estilo: Todos</option>
                {TAGS.filter(Boolean).map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'title_asc' | 'bpm_asc' | 'bpm_desc')}
                style={{
                  backgroundColor: palette.surface,
                  color: palette.text,
                  border: `1px solid ${palette.inputBorder}`,
                  borderRadius: '10px',
                  padding: '9px 10px',
                  fontSize: '13px',
                }}
              >
                <option value="title_asc">Orden: A–Z</option>
                <option value="bpm_asc">BPM: menor a mayor</option>
                <option value="bpm_desc">BPM: mayor a menor</option>
              </select>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(280px, 1.15fr) minmax(280px, 0.95fr)',
                gap: '14px',
                overflowY: 'auto',
                minHeight: 0,
                flex: 1,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto' }}>
                {loading ? (
                  <p style={{ color: palette.muted, fontSize: '13px' }}>Cargando canciones...</p>
                ) : sortedSongs.length === 0 ? (
                  <p style={{ color: palette.muted, fontSize: '13px' }}>
                    No hay canciones que coincidan con el filtro.
                  </p>
                ) : listMode === 'table' ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${palette.border}`, color: palette.muted, textAlign: 'left' }}>
                        <th style={{ padding: '8px 6px' }}>Título</th>
                        <th style={{ padding: '8px 6px' }}>Artista</th>
                        <th style={{ padding: '8px 6px' }}>Tono</th>
                        <th style={{ padding: '8px 6px' }}>BPM</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedSongs.map((song) => {
                        const active = selectedSong?.id === song.id;
                        return (
                          <tr
                            key={song.id}
                            onClick={() => setSelectedSong(song)}
                            style={{
                              cursor: 'pointer',
                              backgroundColor: active ? palette.accentSoft : 'transparent',
                              borderBottom: `1px solid ${palette.border}`,
                            }}
                          >
                            <td style={{ padding: '9px 6px', fontWeight: 700 }}>{song.title}</td>
                            <td style={{ padding: '9px 6px', color: palette.muted }}>{song.artist || '—'}</td>
                            <td style={{ padding: '9px 6px', fontWeight: 700 }}>{song.original_key}</td>
                            <td style={{ padding: '9px 6px' }}>{song.bpm ?? '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  sortedSongs.map((song) => {
                    const active = selectedSong?.id === song.id;
                    return (
                      <button
                        key={song.id}
                        type="button"
                        onClick={() => setSelectedSong(song)}
                        style={{
                          textAlign: 'left',
                          backgroundColor: active ? palette.accentSoft : palette.surface,
                          color: palette.text,
                          border: `1px solid ${active ? palette.accent : palette.border}`,
                          borderRadius: '12px',
                          padding: '12px',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <strong style={{ fontSize: '14px' }}>{song.title}</strong>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: palette.accent }}>
                            {song.original_key} · {song.bpm ?? '--'} BPM
                          </span>
                        </div>
                        <span style={{ fontSize: '12px', color: palette.muted }}>
                          {song.artist || 'Sin artista'} {song.already_in_group ? '· En tu grupo' : ''}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div
                style={{
                  backgroundColor: palette.surface,
                  border: `1px solid ${palette.border}`,
                  borderRadius: '14px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  overflowY: 'auto',
                }}
              >
                {selectedSong ? (
                  <>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
                        {selectedSong.title}
                      </h3>
                      <p style={{ margin: '2px 0 0', fontSize: '12px', color: palette.muted }}>
                        {selectedSong.artist || 'Repertorio base'} · Compás {selectedSong.time_signature}
                      </p>
                    </div>

                    <pre
                      style={{
                        margin: 0,
                        padding: '12px',
                        borderRadius: '10px',
                        backgroundColor: palette.modalBg,
                        border: `1px solid ${palette.border}`,
                        fontSize: '12px',
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      }}
                    >
                      {selectedSong.content_chordpro}
                    </pre>

                    {selectedSong.general_notes && (
                      <p style={{ margin: 0, fontSize: '12px', color: palette.muted }}>
                        Nota: {selectedSong.general_notes}
                      </p>
                    )}

                    {isDirector ? (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 100px', gap: '8px' }}>
                          <select
                            value={targetSetlistId}
                            onChange={(e) => setTargetSetlistId(e.target.value)}
                            style={{
                              backgroundColor: palette.modalBg,
                              color: palette.text,
                              border: `1px solid ${palette.inputBorder}`,
                              borderRadius: '8px',
                              padding: '7px 8px',
                              fontSize: '12px',
                            }}
                          >
                            <option value="">Sin setlist (solo grupo)</option>
                            {setlists.map((sl) => (
                              <option key={sl.id} value={sl.id}>
                                {sl.name}
                              </option>
                            ))}
                          </select>
                          <input
                            value={targetKey}
                            onChange={(e) => setTargetKey(e.target.value)}
                            placeholder="Tono"
                            style={{
                              backgroundColor: palette.modalBg,
                              color: palette.text,
                              border: `1px solid ${palette.inputBorder}`,
                              borderRadius: '8px',
                              padding: '7px 8px',
                              fontSize: '12px',
                            }}
                          />
                          <input
                            value={bpmOverride}
                            onChange={(e) => setBpmOverride(e.target.value)}
                            placeholder="BPM"
                            style={{
                              backgroundColor: palette.modalBg,
                              color: palette.text,
                              border: `1px solid ${palette.inputBorder}`,
                              borderRadius: '8px',
                              padding: '7px 8px',
                              fontSize: '12px',
                            }}
                          />
                        </div>

                        <input
                          value={directorCues}
                          onChange={(e) => setDirectorCues(e.target.value)}
                          placeholder="Señales del director (opcional, ej: intro en piano)"
                          style={{
                            backgroundColor: palette.modalBg,
                            color: palette.text,
                            border: `1px solid ${palette.inputBorder}`,
                            borderRadius: '8px',
                            padding: '8px 10px',
                            fontSize: '12px',
                          }}
                        />

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          <button
                            type="button"
                            disabled={submittingId === selectedSong.id}
                            onClick={() => void handleAdopt(selectedSong, false)}
                            style={{
                              backgroundColor: palette.modalBg,
                              color: palette.text,
                              border: `1px solid ${palette.inputBorder}`,
                              borderRadius: '9px',
                              padding: '9px 12px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: submittingId === selectedSong.id ? 'not-allowed' : 'pointer',
                            }}
                          >
                            {selectedSong.already_in_group ? 'Ya en el grupo' : 'Copiar al grupo'}
                          </button>

                          <button
                            type="button"
                            disabled={submittingId === selectedSong.id || !targetSetlistId}
                            onClick={() => void handleAdopt(selectedSong, true)}
                            style={{
                              backgroundColor: targetSetlistId ? palette.accent : palette.border,
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '9px',
                              padding: '9px 14px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: targetSetlistId ? 'pointer' : 'not-allowed',
                            }}
                          >
                            {submittingId === selectedSong.id ? 'Agregando...' : 'Usar en setlist'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <p style={{ margin: 0, fontSize: '12px', color: palette.muted }}>
                        Modo músico: solo vista previa. Pide a tu director que copie la canción al grupo.
                      </p>
                    )}
                  </>
                ) : (
                  <p style={{ color: palette.muted, fontSize: '13px' }}>
                    Selecciona una canción para ver su partitura ChordPro.
                  </p>
                )}
              </div>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', flex: 1 }}>
            {loadingSubmissions ? (
              <p style={{ color: palette.muted, fontSize: '13px' }}>Cargando aportes...</p>
            ) : submissions.length === 0 ? (
              <p style={{ color: palette.muted, fontSize: '13px' }}>
                Tu grupo aún no ha enviado aportes a la biblioteca global.
              </p>
            ) : (
              submissions.map((sub) => {
                const badge = renderStatusBadge(sub.status);
                return (
                  <div
                    key={sub.id}
                    style={{
                      backgroundColor: palette.surface,
                      border: `1px solid ${palette.border}`,
                      borderRadius: '12px',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                      <div>
                        <strong style={{ fontSize: '14px' }}>{sub.title}</strong>
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: palette.muted }}>
                          {sub.artist || 'Sin artista'} · {sub.original_key}
                          {sub.bpm ? ` · ${sub.bpm} BPM` : ''}
                        </span>
                      </div>
                      <span
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.color,
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '3px 9px',
                          borderRadius: '999px',
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {sub.review_notes && (
                      <p style={{ margin: 0, fontSize: '12px', color: palette.muted }}>
                        Nota de revisión: {sub.review_notes}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setError(null);
          setOpen(true);
        }}
        style={{
          backgroundColor: palette.btnBg,
          color: palette.btnText,
          border: `1px solid ${palette.btnBorder}`,
          padding: '10px 14px',
          borderRadius: '9px',
          cursor: 'pointer',
          fontWeight: 700,
          fontSize: '13px',
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
        }}
      >
        Biblioteca
      </button>
      {mounted && modalContent ? createPortal(modalContent, document.body) : null}
    </>
  );
}