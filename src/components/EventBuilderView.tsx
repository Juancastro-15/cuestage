'use client';

import React, { useState } from 'react';
import type { ResolvedTheme } from '@/hooks/useCueStageSettings';

export interface EventParticipantSlot {
  id: string;
  section: string; // Ej. "Vocalistas", "Banda"
  label: string;   // Ej. "All", "Voz principal", "Guitarra"
  userId: string | null;
  userIds?: string[];
}

export interface EventDraftPayload {
  id?: string;
  title: string;
  date: string;
  time: string;
  location: string;
  coverUrl: string | null;
  isDraft: boolean;
  slots: EventParticipantSlot[];
  rehearsals: string[];
  reminders: string[];
}

interface GroupMemberOption {
  user_id: string;
  name: string;
  role: string;
}

interface EventBuilderViewProps {
  theme: ResolvedTheme;
  members: GroupMemberOption[];
  initialValue?: Partial<EventDraftPayload>;
  onCancel: () => void;
  onSaveDraft: (payload: EventDraftPayload) => Promise<void> | void;
  onPublish: (payload: EventDraftPayload) => Promise<void> | void;
}

const DEFAULT_SLOTS: EventParticipantSlot[] = [
  { id: 'slot-vocals', section: 'Vocalistas', label: 'All', userId: null },
  { id: 'slot-band', section: 'Banda', label: 'All', userId: null },
];

export function EventBuilderView({
  theme,
  members,
  initialValue,
  onCancel,
  onSaveDraft,
  onPublish,
}: EventBuilderViewProps) {
  const isDark = theme === 'dark';

  const [title, setTitle] = useState(initialValue?.title ?? '');
  const [date, setDate] = useState(initialValue?.date ?? '');
  const [time, setTime] = useState(initialValue?.time ?? '');
  const [location, setLocation] = useState(initialValue?.location ?? '');
  const [coverUrl, setCoverUrl] = useState<string | null>(initialValue?.coverUrl ?? null);
  const [slots, setSlots] = useState<EventParticipantSlot[]>(initialValue?.slots ?? DEFAULT_SLOTS);
  const [rehearsals, setRehearsals] = useState<string[]>(initialValue?.rehearsals ?? []);
  const [reminders, setReminders] = useState<string[]>(initialValue?.reminders ?? []);

  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [newSectionName, setNewSectionName] = useState('');
  const [addingRehearsal, setAddingRehearsal] = useState(false);
  const [rehearsalInput, setRehearsalInput] = useState('');
  const [addingReminder, setAddingReminder] = useState(false);
  const [reminderInput, setReminderInput] = useState('');
  const [submitting, setSubmitting] = useState<'draft' | 'publish' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const hasDateAndTime = Boolean(date && time);

  const surface = isDark ? '#111827' : '#ffffff';
  const subtle = isDark ? '#0b1220' : '#f8fafc';
  const border = isDark ? '#1f2937' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';
  const infoBg = isDark ? '#0f2942' : '#dceefb';
  const infoBorder = isDark ? '#1d4ed8' : '#bae6fd';

  function handleCoverFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCoverUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function addRoleSection(e: React.FormEvent) {
    e.preventDefault();
    const clean = newSectionName.trim();
    if (!clean) return;
    setSlots((prev) => [
      ...prev,
      { id: `slot-${Date.now()}`, section: clean, label: 'All', userId: null },
    ]);
    setNewSectionName('');
  }

  function assignSlotMember(slotId: string, userId: string | null) {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, userId } : s)));
    setEditingSlotId(null);
  }

  function buildPayload(isDraft: boolean): EventDraftPayload {
    return {
      id: initialValue?.id,
      title: title.trim() || 'Evento sin título',
      date,
      time,
      location: location.trim(),
      coverUrl,
      isDraft,
      slots,
      rehearsals,
      reminders,
    };
  }

  async function handleAction(isDraft: boolean) {
    setErrorMsg('');
    if (!isDraft && !hasDateAndTime) {
      setErrorMsg('Elige fecha y hora antes de publicar el evento.');
      return;
    }
    setSubmitting(isDraft ? 'draft' : 'publish');
    try {
      const payload = buildPayload(isDraft);
      if (isDraft) await onSaveDraft(payload);
      else await onPublish(payload);
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Barra superior */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ fontSize: '12px', color: textSecondary }}>Eventos &gt; Nuevo evento</div>
          <h1 style={{ margin: '2px 0 0', fontSize: '24px', fontWeight: 800, color: textPrimary }}>
            Nuevo evento
          </h1>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              padding: '9px 14px',
              borderRadius: '10px',
              border: `1px solid ${border}`,
              backgroundColor: surface,
              color: textPrimary,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleAction(true)}
            style={{
              padding: '9px 14px',
              borderRadius: '10px',
              border: `1px solid #93c5fd`,
              backgroundColor: surface,
              color: '#2563eb',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {submitting === 'draft' ? 'Guardando...' : 'Guardar borrador'}
          </button>
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleAction(false)}
            style={{
              padding: '9px 16px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#2563eb',
              color: '#ffffff',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {submitting === 'publish' ? 'Publicando...' : '➤ Publicar evento'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '10px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Tarjeta de portada */}
      <section
        style={{
          position: 'relative',
          backgroundColor: surface,
          border: `1px solid ${border}`,
          borderRadius: '18px',
          padding: '22px',
          minHeight: '210px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '18px',
          backgroundImage: coverUrl ? `linear-gradient(to top, rgba(9,13,22,0.78), rgba(9,13,22,0.25)), url(${coverUrl})` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: '999px',
              backgroundColor: isDark ? 'rgba(17,24,39,0.9)' : '#f1f5f9',
              color: textPrimary,
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '999px', backgroundColor: '#b45309' }} />
            Borrador
          </span>

          <label
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: `1px solid ${border}`,
              backgroundColor: surface,
              color: textPrimary,
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Añadir una foto de portada
            <input type="file" accept="image/*" onChange={handleCoverFile} hidden />
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Evento sin título"
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              outline: 'none',
              fontSize: '30px',
              fontWeight: 800,
              color: coverUrl ? '#ffffff' : textPrimary,
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <input
              type="date"
              aria-label="Elige una fecha"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: '999px',
                border: `1px solid ${border}`,
                backgroundColor: surface,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
              }}
            />
            <input
              type="time"
              aria-label="Elige una hora"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: '999px',
                border: `1px solid ${border}`,
                backgroundColor: surface,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
              }}
            />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Añadir una ubicación"
              style={{
                padding: '7px 14px',
                borderRadius: '999px',
                border: `1px solid ${border}`,
                backgroundColor: surface,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                minWidth: '185px',
              }}
            />
          </div>
        </div>
      </section>

      {/* Grid principal: Participantes + Ensayos / Recordatorios */}
      <div className="cs-event-overview-grid">
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: textSecondary }}>
              Participantes · las invitaciones salen al publicar
            </div>
            <form onSubmit={addRoleSection} style={{ display: 'flex', gap: '6px' }}>
              <input
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                placeholder="Nueva área (ej. Sonido)"
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: `1px solid ${border}`,
                  backgroundColor: surface,
                  color: textPrimary,
                  fontSize: '12px',
                }}
              />
              <button
                type="submit"
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: `1px solid ${border}`,
                  backgroundColor: subtle,
                  color: textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                + Área
              </button>
            </form>
          </div>

          {!hasDateAndTime && (
            <div
              style={{
                backgroundColor: infoBg,
                border: `1px solid ${infoBorder}`,
                borderRadius: '14px',
                padding: '16px 18px',
                color: textPrimary,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '10px' }}>
                ⓘ Elige una fecha y hora para asignar participantes
              </div>
              <button
                type="button"
                onClick={() => {
                  const input = document.querySelector<HTMLInputElement>('input[type="date"]');
                  input?.focus();
                }}
                style={{
                  backgroundColor: surface,
                  color: textPrimary,
                  border: `1px solid ${border}`,
                  borderRadius: '9px',
                  padding: '7px 14px',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                📅 Elige una fecha
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {slots.map((slot) => {
              const assignedMember = members.find((m) => m.user_id === slot.userId) ?? null;
              const isEditing = editingSlotId === slot.id;
              return (
                <div
                  key={slot.id}
                  style={{
                    backgroundColor: surface,
                    border: `1px solid ${border}`,
                    borderRadius: '14px',
                    padding: '16px',
                    opacity: hasDateAndTime ? 1 : 0.72,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '15px', color: textPrimary }}>{slot.section}</div>
                    <div style={{ fontSize: '12px', color: textSecondary }}>
                      {assignedMember ? '1 de 1 posición cubierta' : '0 de 1 posición cubierta'}
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: '12px',
                      color: textSecondary,
                      padding: '6px 8px',
                      borderRadius: '8px',
                      backgroundColor: subtle,
                    }}
                  >
                    {slot.label}
                  </div>

                  {!hasDateAndTime ? (
                    <span style={{ fontSize: '13px', color: '#2563eb', fontWeight: 600 }}>
                      ⊕ Asignar a alguien
                    </span>
                  ) : isEditing ? (
                    <select
                      autoFocus
                      value={slot.userId ?? ''}
                      onChange={(e) => assignSlotMember(slot.id, e.target.value || null)}
                      onBlur={() => setEditingSlotId(null)}
                      style={{
                        padding: '8px',
                        borderRadius: '8px',
                        border: `1px solid ${border}`,
                        backgroundColor: subtle,
                        color: textPrimary,
                        fontSize: '13px',
                      }}
                    >
                      <option value="">Sin asignar</option>
                      {members.map((m) => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.name} ({m.role})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingSlotId(slot.id)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        color: assignedMember ? textPrimary : '#2563eb',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      {assignedMember ? `✓ ${assignedMember.name}` : '⊕ Asignar a alguien'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Columna lateral: Ensayos y Recordatorios */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section style={{ backgroundColor: surface, border: `1px solid ${border}`, borderRadius: '16px', padding: '18px' }}>
            <div style={{ fontWeight: 800, fontSize: '15px', marginBottom: '12px' }}>Ensayos</div>
            {rehearsals.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '12px 0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Aún no hay ensayos</div>
                <div style={{ fontSize: '12px', color: textSecondary, marginTop: '4px' }}>
                  Añade uno para que el equipo planifique un ensayo general.
                </div>
              </div>
            ) : (
              <ul style={{ margin: '0 0 10px', paddingLeft: '18px', fontSize: '13px' }}>
                {rehearsals.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {addingRehearsal ? (
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                <input
                  value={rehearsalInput}
                  onChange={(e) => setRehearsalInput(e.target.value)}
                  placeholder="Ej. Jueves 19:00"
                  style={{ flex: 1, padding: '7px 10px', borderRadius: '8px', border: `1px solid ${border}`, backgroundColor: subtle, color: textPrimary, fontSize: '12px' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (rehearsalInput.trim()) setRehearsals((prev) => [...prev, rehearsalInput.trim()]);
                    setRehearsalInput('');
                    setAddingRehearsal(false);
                  }}
                  style={{ padding: '7px 10px', borderRadius: '8px', border: 'none', backgroundColor: '#2563eb', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  OK
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingRehearsal(true)}
                style={{ width: '100%', marginTop: '8px', padding: '8px', border: 'none', borderTop: `1px solid ${border}`, background: 'transparent', color: '#2563eb', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                + Añadir ensayo
              </button>
            )}
          </section>

          <section style={{ backgroundColor: surface, border: `1px solid ${border}`, borderRadius: '16px', padding: '18px' }}>
            <div style={{ fontWeight: 800, fontSize: '15px', marginBottom: '12px' }}>Recordatorios</div>
            {reminders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '12px 0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Aún no hay recordatorios</div>
                <div style={{ fontSize: '12px', color: textSecondary, marginTop: '4px' }}>
                  Recuerda al equipo antes del evento.
                </div>
              </div>
            ) : (
              <ul style={{ margin: '0 0 10px', paddingLeft: '18px', fontSize: '13px' }}>
                {reminders.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {addingReminder ? (
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                <input
                  value={reminderInput}
                  onChange={(e) => setReminderInput(e.target.value)}
                  placeholder="Ej. Llegar 30 min antes"
                  style={{ flex: 1, padding: '7px 10px', borderRadius: '8px', border: `1px solid ${border}`, backgroundColor: subtle, color: textPrimary, fontSize: '12px' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (reminderInput.trim()) setReminders((prev) => [...prev, reminderInput.trim()]);
                    setReminderInput('');
                    setAddingReminder(false);
                  }}
                  style={{ padding: '7px 10px', borderRadius: '8px', border: 'none', backgroundColor: '#2563eb', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  OK
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingReminder(true)}
                style={{ width: '100%', marginTop: '8px', padding: '8px', border: 'none', borderTop: `1px solid ${border}`, background: 'transparent', color: '#2563eb', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                + Añadir recordatorio
              </button>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}