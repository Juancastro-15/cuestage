'use client';

import React, { useCallback, useEffect, useState } from 'react';

export interface LibrarySubmissionItem {
  id: string;
  source_group_id: string;
  source_song_id: string;
  submitted_by: string;
  title: string;
  artist: string | null;
  original_key: string;
  bpm: number | null;
  time_signature: string;
  tags: string[] | null;
  content_chordpro: string;
  general_notes: string | null;
  status: 'pending' | 'approved' | 'rejected';
  review_notes?: string | null;
  created_at: string;
}

interface LibraryReviewQueueProps {
  onApproved?: () => Promise<void> | void;
}

type FilterStatus = 'pending' | 'approved' | 'rejected';

export function LibraryReviewQueue({ onApproved }: LibraryReviewQueueProps) {
  const [status, setStatus] = useState<FilterStatus>('pending');
  const [items, setItems] = useState<LibrarySubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadSubmissions = useCallback(async (targetStatus: FilterStatus) => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/library/submissions?status=${targetStatus}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron cargar las solicitudes');
      }
      setItems(Array.isArray(data.submissions) ? data.submissions : []);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error cargando cola',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubmissions(status);
  }, [status, loadSubmissions]);

  const handleApprove = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/library/submissions/${id}/approve`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo aprobar');
      }
      setFeedback({ type: 'ok', text: 'Canción aprobada y publicada en Biblioteca Global.' });
      await loadSubmissions(status);
      await onApproved?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al aprobar',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const notes = (notesById[id] ?? '').trim();
      const res = await fetch(`/api/library/submissions/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notes || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo rechazar');
      }
      setFeedback({ type: 'ok', text: 'Solicitud rechazada.' });
      await loadSubmissions(status);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al rechazar',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px' }}>
          {(['pending', 'approved', 'rejected'] as FilterStatus[]).map((tab) => {
            const active = status === tab;
            const label =
              tab === 'pending' ? 'Pendientes' : tab === 'approved' ? 'Aprobadas' : 'Rechazadas';
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatus(tab)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: active ? '1px solid #4f46e5' : '1px solid #cbd5e1',
                  backgroundColor: active ? '#eef2ff' : '#ffffff',
                  color: active ? '#3730a3' : '#334155',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadSubmissions(status)}
          style={{
            padding: '7px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            border: '1px solid #cbd5e1',
            backgroundColor: '#f8fafc',
            color: '#0f172a',
          }}
        >
          Actualizar
        </button>
      </div>

      {feedback && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
            fontSize: '12px',
            fontWeight: 700,
            backgroundColor: feedback.type === 'ok' ? '#f0fdf4' : '#fef2f2',
            color: feedback.type === 'ok' ? '#15803d' : '#b91c1c',
            border: `1px solid ${feedback.type === 'ok' ? '#bbf7d0' : '#fecaca'}`,
          }}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div style={{ fontSize: '13px', color: '#64748b' }}>Cargando solicitudes...</div>
      ) : items.length === 0 ? (
        <div
          style={{
            padding: '18px',
            borderRadius: '12px',
            border: '1px dashed #cbd5e1',
            fontSize: '13px',
            color: '#64748b',
          }}
        >
          No hay canciones en estado <strong>{status}</strong>.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {items.map((item) => {
            const isExpanded = expandedId === item.id;
            const isBusy = busyId === item.id;

            return (
              <div
                key={item.id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '14px',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '15px', color: '#0f172a' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                      {item.artist || 'Sin artista'} · Tono: <strong>{item.original_key}</strong>
                      {item.bpm ? ` · ${item.bpm} BPM` : ''} · {item.time_signature}
                    </div>
                    {item.tags && item.tags.length > 0 && (
                      <div style={{ fontSize: '11px', color: '#4f46e5', marginTop: '4px' }}>
                        Etiquetas: {item.tags.join(', ')}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {isExpanded ? 'Ocultar ChordPro' : 'Ver ChordPro'}
                    </button>

                    {item.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(item.id)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: '#16a34a',
                            color: '#ffffff',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {isBusy ? 'Procesando...' : 'Aprobar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReject(item.id)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: '1px solid #fecaca',
                            backgroundColor: '#fef2f2',
                            color: '#b91c1c',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          Rechazar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {item.status === 'pending' && (
                  <input
                    value={notesById[item.id] ?? ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Motivo opcional de rechazo (ej. acordes incompletos o formato)"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                )}

                {item.review_notes && item.status !== 'pending' && (
                  <div style={{ fontSize: '12px', color: '#475569' }}>
                    Nota de revisión: <em>{item.review_notes}</em>
                  </div>
                )}

                {isExpanded && (
                  <pre
                    style={{
                      margin: 0,
                      padding: '10px',
                      borderRadius: '8px',
                      backgroundColor: '#0f172a',
                      color: '#e2e8f0',
                      fontSize: '12px',
                      overflowX: 'auto',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {item.content_chordpro}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}