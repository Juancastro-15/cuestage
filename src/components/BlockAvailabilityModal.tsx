'use client';

import React, { useEffect, useState } from 'react';
import type { ResolvedTheme } from '@/hooks/useCueStageSettings';

export interface AvailabilityBlock {
  id: string;
  groupId: string;
  userId: string;
  userName: string;
  reason: string;
  allDay: boolean;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  startTime?: string;
  endTime?: string;
}

interface Props {
  open: boolean;
  theme: ResolvedTheme;
  groupId: string;
  userId: string;
  userName: string;
  defaultDate: string; // YYYY-MM-DD
  onClose: () => void;
  onSave: (block: AvailabilityBlock) => void;
}

export function BlockAvailabilityModal({
  open,
  theme,
  groupId,
  userId,
  userName,
  defaultDate,
  onClose,
  onSave,
}: Props) {
  const isDark = theme === 'dark';
  const [reason, setReason] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('12:00');

  useEffect(() => {
    if (!open) return;
    setReason('');
    setAllDay(true);
    setStartDate(defaultDate);
    setEndDate(defaultDate);
    setStartTime('08:00');
    setEndTime('12:00');
  }, [open, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const invalidRange = Boolean(startDate && endDate && endDate < startDate);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!groupId || invalidRange) return;

    onSave({
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      groupId,
      userId,
      userName,
      reason: reason.trim() || 'No disponible',
      allDay,
      startDate,
      endDate,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime,
    });
    onClose();
  }

  const surface = isDark ? '#111827' : '#ffffff';
  const border = isDark ? '#334155' : '#cbd5e1';
  const text = isDark ? '#f8fafc' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#64748b';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="block-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(2, 6, 23, 0.55)',
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
        zIndex: 120,
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: surface,
          color: text,
          border: `1px solid ${border}`,
          borderRadius: '20px',
          padding: '24px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 id="block-modal-title" style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>
            Nuevo bloqueo
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              border: 'none',
              background: 'transparent',
              color: muted,
              fontSize: '22px',
              cursor: 'pointer',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, marginBottom: '6px' }}>
            Razón
          </label>
          <input
            type="text"
            maxLength={150}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Escalando el Everest"
            style={{
              width: '100%',
              padding: '12px 14px',
              borderRadius: '12px',
              border: '2px solid #2563eb',
              backgroundColor: isDark ? '#0b1220' : '#ffffff',
              color: text,
              fontSize: '15px',
              outline: 'none',
            }}
          />
          <div style={{ fontSize: '12px', color: muted, marginTop: '6px' }}>
            {reason.length}/150
          </div>
        </div>

        <label
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
            fontSize: '15px',
            fontWeight: 700,
          }}
        >
          <span>Todo el día</span>
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
            style={{ width: '20px', height: '20px', accentColor: '#2563eb', cursor: 'pointer' }}
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: muted, marginBottom: '6px' }}>
              Comienza
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '12px',
                border: `1px solid ${border}`,
                backgroundColor: isDark ? '#0b1220' : '#ffffff',
                color: text,
                fontSize: '14px',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: muted, marginBottom: '6px' }}>
              Termina
            </label>
            <input
              type="date"
              required
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '12px',
                border: `1px solid ${invalidRange ? '#dc2626' : border}`,
                backgroundColor: isDark ? '#0b1220' : '#ffffff',
                color: text,
                fontSize: '14px',
              }}
            />
          </div>
        </div>

        {!allDay && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: muted, marginBottom: '6px' }}>
                Hora inicio
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: `1px solid ${border}`,
                  backgroundColor: isDark ? '#0b1220' : '#ffffff',
                  color: text,
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: muted, marginBottom: '6px' }}>
                Hora fin
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: `1px solid ${border}`,
                  backgroundColor: isDark ? '#0b1220' : '#ffffff',
                  color: text,
                }}
              />
            </div>
          </div>
        )}

        {invalidRange && (
          <div style={{ fontSize: '12px', color: '#dc2626', fontWeight: 600 }}>
            La fecha final no puede ser anterior a la inicial.
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '10px 16px',
              borderRadius: '999px',
              border: `1px solid ${border}`,
              backgroundColor: 'transparent',
              color: text,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cancelar <span style={{ fontSize: '11px', color: muted, marginLeft: '4px' }}>Esc</span>
          </button>
          <button
            type="submit"
            disabled={invalidRange}
            style={{
              padding: '10px 20px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: invalidRange ? '#93c5fd' : '#2563eb',
              color: '#ffffff',
              fontWeight: 800,
              cursor: invalidRange ? 'not-allowed' : 'pointer',
            }}
          >
            Añadir ↵
          </button>
        </div>
      </form>
    </div>
  );
}