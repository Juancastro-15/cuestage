'use client';

import React, { useMemo, useState } from 'react';
import { type ResolvedTheme } from '@/hooks/useCueStageSettings';
import type { AvailabilityBlock } from '@/components/BlockAvailabilityModal';

export interface CalendarEventItem {
  id: string;
  name: string;
  event_date: string | null;
  song_count: number;
  time?: string;
  location?: string;
  status?: 'programado' | 'en_vivo' | 'finalizado';
}

interface ScheduleCalendarProps {
  events: CalendarEventItem[];
  blocks?: AvailabilityBlock[];
  theme: ResolvedTheme;
  isDirector: boolean;
  onSelectEvent: (eventId: string) => void;
  onStartEvent: (eventId: string) => void;
  onCreateEventForDate?: (dateIso: string) => void;
  onOpenBlockModal?: (dateIso: string) => void;
  onDeleteBlock?: (blockId: string) => void;
}

const WEEKDAYS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

function toDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCalendarCells(year: number, month: number): Array<Date | null> {
  const firstDay = new Date(year, month, 1);
  // Convertir domingo (0) a 6 y lunes (1) a 0
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<Date | null> = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(new Date(year, month, day));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function isDateInBlock(iso: string, block: AvailabilityBlock): boolean {
  const start = block.startDate || block.endDate;
  const end = block.endDate || block.startDate;
  if (!start || !end) return false;
  return iso >= start && iso <= end;
}

export function ScheduleCalendar({
  events,
  blocks = [],
  theme,
  isDirector,
  onSelectEvent,
  onStartEvent,
  onCreateEventForDate,
  onOpenBlockModal,
  onDeleteBlock,
}: ScheduleCalendarProps) {
  const isDark = theme === 'dark';
  const todayIso = useMemo(() => toDateIso(new Date()), []);

  const [viewDate, setViewDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const cells = useMemo(() => getCalendarCells(year, month), [year, month]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      if (!ev.event_date) continue;
      const key = ev.event_date.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('es-CO', {
        month: 'long',
        year: 'numeric',
      }).format(viewDate),
    [viewDate]
  );

  const selectedDateLabel = useMemo(() => {
    const [y, m, d] = selectedIso.split('-').map(Number);
    return new Intl.DateTimeFormat('es-CO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(y, m - 1, d));
  }, [selectedIso]);

  const selectedEvents = eventsByDate.get(selectedIso) ?? [];
  const selectedBlocks = useMemo(
    () => blocks.filter((b) => isDateInBlock(selectedIso, b)),
    [blocks, selectedIso]
  );

  const cardStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#111827' : '#ffffff',
    border: isDark ? '1px solid #1f2937' : '1px solid #e2e8f0',
    borderRadius: '18px',
    boxShadow: isDark
      ? '0 10px 30px rgba(0, 0, 0, 0.35)'
      : '0 4px 20px rgba(15, 23, 42, 0.04)',
  };

  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';
  const subtleBg = isDark ? '#0b1220' : '#f8fafc';
  const borderColor = isDark ? '#1f2937' : '#e2e8f0';
  const blockBg = isDark ? '#292104' : '#fffbeb';
  const blockBorder = isDark ? '#854d0e' : '#fde68a';
  const blockText = isDark ? '#fef08a' : '#92400e';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '860px', width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: '26px', fontWeight: 800, color: textPrimary }}>
          Mi Horario
        </h1>

        {onOpenBlockModal && (
          <button
            type="button"
            onClick={() => onOpenBlockModal(selectedIso)}
            style={{
              backgroundColor: isDark ? '#1e293b' : '#ffffff',
              color: textPrimary,
              border: `1px solid ${borderColor}`,
              padding: '9px 14px',
              borderRadius: '10px',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            + Nuevo bloqueo
          </button>
        )}
      </div>

      {/* Tarjeta del calendario mensual */}
      <section style={{ ...cardStyle, padding: '22px 24px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '18px',
          }}
        >
          <span
            style={{
              fontSize: '16px',
              fontWeight: 700,
              color: textPrimary,
              textTransform: 'lowercase',
            }}
          >
            {monthLabel}
          </span>

          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'transparent',
                color: textSecondary,
                cursor: 'pointer',
                fontSize: '18px',
                fontWeight: 700,
              }}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'transparent',
                color: textSecondary,
                cursor: 'pointer',
                fontSize: '18px',
                fontWeight: 700,
              }}
            >
              ›
            </button>
          </div>
        </div>

        {/* Encabezado de días */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            marginBottom: '10px',
            textAlign: 'center',
          }}
        >
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              style={{
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                color: textSecondary,
                padding: '4px 0',
              }}
            >
              {day}
            </div>
          ))}
        </div>

        {/* Días del mes */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            rowGap: '8px',
            textAlign: 'center',
          }}
        >
          {cells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} style={{ height: '42px' }} />;
            }

            const iso = toDateIso(cell);
            const isToday = iso === todayIso;
            const isSelected = iso === selectedIso;
            const hasEvents = (eventsByDate.get(iso)?.length ?? 0) > 0;
            const hasBlocks = blocks.some((b) => isDateInBlock(iso, b));

            return (
              <div
                key={iso}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '44px',
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedIso(iso)}
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '999px',
                    border: isSelected && !isToday ? '2px solid #2563eb' : 'none',
                    backgroundColor: isToday ? '#1d72f3' : 'transparent',
                    color: isToday ? '#ffffff' : textPrimary,
                    fontWeight: isToday || isSelected ? 800 : 500,
                    fontSize: '14px',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {cell.getDate()}
                </button>
                <div style={{ display: 'flex', gap: '3px', marginTop: '2px', height: '5px' }}>
                  <span
                    style={{
                      width: '5px',
                      height: '5px',
                      borderRadius: '999px',
                      backgroundColor: hasEvents ? '#2563eb' : 'transparent',
                    }}
                  />
                  <span
                    style={{
                      width: '5px',
                      height: '5px',
                      borderRadius: '999px',
                      backgroundColor: hasBlocks ? '#d97706' : 'transparent',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Detalle del día seleccionado */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: textPrimary }}>
            {selectedDateLabel}
          </h2>
          <div style={{ display: 'flex', gap: '12px', fontSize: '11px', color: textSecondary }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '999px', backgroundColor: '#2563eb' }} />
              Evento
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '999px', backgroundColor: '#d97706' }} />
              Bloqueo
            </span>
          </div>
        </div>

        <section style={{ ...cardStyle, padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {selectedBlocks.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {selectedBlocks.map((blk) => (
                <div
                  key={blk.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    backgroundColor: blockBg,
                    border: `1px solid ${blockBorder}`,
                    color: blockText,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 800 }}>
                      Bloqueo: {blk.reason}
                    </div>
                    <div style={{ fontSize: '12px', opacity: 0.9, marginTop: '2px' }}>
                      {blk.userName} ·{' '}
                      {blk.startDate === blk.endDate
                        ? blk.startDate
                        : `${blk.startDate} → ${blk.endDate}`}{' '}
                      ·{' '}
                      {blk.allDay
                        ? 'Todo el día'
                        : `${blk.startTime || '08:00'} - ${blk.endTime || '12:00'}`}
                    </div>
                  </div>

                  {onDeleteBlock && (
                    <button
                      type="button"
                      onClick={() => onDeleteBlock(blk.id)}
                      style={{
                        backgroundColor: 'transparent',
                        color: blockText,
                        border: `1px solid ${blockBorder}`,
                        padding: '6px 10px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {selectedEvents.length === 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                padding: selectedBlocks.length > 0 ? '8px 12px 4px' : '18px 12px',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '16px', fontWeight: 700, color: textPrimary }}>
                Nada planificado este día
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: textSecondary, maxWidth: '380px' }}>
                {selectedBlocks.length > 0
                  ? 'Hay bloqueos registrados en esta fecha para que el equipo no programe eventos.'
                  : '¿Estarás fuera este día? Añade un bloqueo para que tu equipo sepa que no debe programarte.'}
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '6px' }}>
                {onOpenBlockModal && (
                  <button
                    type="button"
                    onClick={() => onOpenBlockModal(selectedIso)}
                    style={{
                      backgroundColor: '#1d72f3',
                      color: '#ffffff',
                      border: 'none',
                      padding: '10px 16px',
                      borderRadius: '10px',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    + Nuevo bloqueo
                  </button>
                )}
                {isDirector && onCreateEventForDate && (
                  <button
                    type="button"
                    onClick={() => onCreateEventForDate(selectedIso)}
                    style={{
                      backgroundColor: subtleBg,
                      color: textPrimary,
                      border: `1px solid ${borderColor}`,
                      padding: '10px 16px',
                      borderRadius: '10px',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    + Programar evento
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {selectedEvents.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '14px 16px',
                    borderRadius: '12px',
                    backgroundColor: subtleBg,
                    border: `1px solid ${borderColor}`,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '15px', fontWeight: 700, color: textPrimary }}>
                      {ev.name}
                    </div>
                    <div style={{ fontSize: '12px', color: textSecondary, marginTop: '3px' }}>
                      {ev.time || '08:00'} · {ev.location || 'Iglesia'} · {ev.song_count} canciones
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev.id)}
                      style={{
                        backgroundColor: isDark ? '#1e293b' : '#ffffff',
                        color: textPrimary,
                        border: `1px solid ${borderColor}`,
                        padding: '8px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Ver evento
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartEvent(ev.id)}
                      style={{
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        border: 'none',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Iniciar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}