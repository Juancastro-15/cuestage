'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ResolvedTheme } from '@/hooks/useCueStageSettings';
import type { AvailabilityBlock } from '@/components/BlockAvailabilityModal';
import {
  normalizeGroupRole,
  ROLE_LABELS,
  type GroupRole,
} from '@/lib/group-permissions';

export interface MemberProfileDetails {
  userId: string;
  username?: string;
  phone?: string;
  avatarUrl?: string;
}

type CardRole = GroupRole | 'director' | 'musico';

interface MemberProfileCardProps {
  theme: ResolvedTheme;
  member: {
    user_id: string;
    name: string;
    email: string;
    role: CardRole;
  };
  profile?: MemberProfileDetails;
  blocks?: AvailabilityBlock[];
  canEdit?: boolean;
  onSaveProfile?: (next: MemberProfileDetails) => void;
  onOpenBlockModal?: () => void;
  onDeleteBlock?: (blockId: string) => void;
}

function buildDefaultUsername(name: string, email: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '');
  if (clean.length >= 4) return clean.slice(0, 14);
  return email.split('@')[0] || 'usuario';
}

function getInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return initials || 'CS';
}

async function compressAvatarFile(file: File, maxSize = 256, quality = 0.82): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Lectura inválida'));
    reader.onerror = () => reject(reader.error ?? new Error('Error leyendo imagen'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Imagen no soportada'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function MemberProfileCard({
  theme,
  member,
  profile,
  blocks = [],
  canEdit = false,
  onSaveProfile,
  onOpenBlockModal,
  onDeleteBlock,
}: MemberProfileCardProps) {
  const isDark = theme === 'dark';
  const [tab, setTab] = useState<'personal' | 'horario'>('personal');
  const [editing, setEditing] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);

  const initialUsername = profile?.username || buildDefaultUsername(member.name, member.email);
  const [username, setUsername] = useState(initialUsername);
  const [phone, setPhone] = useState(profile?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setUsername(profile?.username || buildDefaultUsername(member.name, member.email));
    setPhone(profile?.phone || '');
    setAvatarUrl(profile?.avatarUrl || '');
    setEditing(false);
  }, [member.user_id, member.name, member.email, profile?.username, profile?.phone, profile?.avatarUrl]);

  const normalizedRole = normalizeGroupRole(member.role);
  const roleLabel = ROLE_LABELS[normalizedRole].toUpperCase();

  const cardBg = isDark ? '#111827' : '#ffffff';
  const border = isDark ? '#1f2937' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';
  const pillBg = isDark ? '#172554' : '#e0f2fe';
  const pillText = isDark ? '#93c5fd' : '#0284c7';
  const segBg = isDark ? '#0b1220' : '#f1f5f9';
  const segActive = isDark ? '#1e293b' : '#ffffff';

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 6_000_000) {
      window.alert('Elige una imagen menor a 6 MB.');
      return;
    }

    setSavingAvatar(true);
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
    } catch {
      window.alert('No se pudo procesar la imagen.');
    } finally {
      setSavingAvatar(false);
    }
  }

  function commitProfileSave() {
    onSaveProfile?.({
      userId: member.user_id,
      username: username.trim() || initialUsername,
      phone: phone.trim(),
      avatarUrl: avatarUrl || undefined,
    });
    setEditing(false);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    commitProfileSave();
  }

  const memberBlocks = blocks.filter((b) => {
    const blockWithSnake = b as AvailabilityBlock & { user_id?: string };
    const blockUserId = b.userId ?? blockWithSnake.user_id;
    return blockUserId === member.user_id;
  });

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <section
        style={{
          backgroundColor: cardBg,
          border: `1px solid ${border}`,
          borderRadius: '18px',
          padding: '20px 24px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px', minWidth: 0 }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={member.name}
                style={{
                  width: '76px',
                  height: '76px',
                  borderRadius: '999px',
                  objectFit: 'cover',
                  border: `2px solid ${border}`,
                }}
              />
            ) : (
              <div
                style={{
                  width: '76px',
                  height: '76px',
                  borderRadius: '999px',
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: '24px',
                  fontWeight: 800,
                }}
              >
                {getInitials(member.name)}
              </div>
            )}

            {canEdit && editing && (
              <button
                type="button"
                disabled={savingAvatar}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  position: 'absolute',
                  bottom: -2,
                  right: -2,
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  border: '2px solid #ffffff',
                  borderRadius: '999px',
                  padding: '3px 8px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: savingAvatar ? 'wait' : 'pointer',
                }}
              >
                {savingAvatar ? '...' : 'Foto'}
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              style={{ display: 'none' }}
            />
          </div>

          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: '22px', fontWeight: 800, color: textPrimary }}>
              {member.name}
            </h2>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: pillBg,
                color: pillText,
                padding: '4px 10px',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.04em',
              }}
            >
              {roleLabel}
            </span>
          </div>
        </div>

        {canEdit && (
          <div style={{ display: 'flex', gap: '8px' }}>
            {editing ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setUsername(initialUsername);
                    setPhone(profile?.phone || '');
                    setAvatarUrl(profile?.avatarUrl || '');
                    setEditing(false);
                  }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: `1px solid ${border}`,
                    backgroundColor: 'transparent',
                    color: textSecondary,
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAvatar}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: savingAvatar ? 'wait' : 'pointer',
                  }}
                >
                  Guardar perfil
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: `1px solid ${border}`,
                  backgroundColor: segBg,
                  color: textPrimary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Editar perfil
              </button>
            )}
          </div>
        )}
      </section>

      <div
        style={{
          display: 'inline-flex',
          alignSelf: 'flex-start',
          backgroundColor: segBg,
          padding: '4px',
          borderRadius: '999px',
          border: `1px solid ${border}`,
        }}
      >
        <button
          type="button"
          onClick={() => setTab('personal')}
          style={{
            padding: '8px 16px',
            borderRadius: '999px',
            border: 'none',
            backgroundColor: tab === 'personal' ? segActive : 'transparent',
            color: tab === 'personal' ? textPrimary : textSecondary,
            fontWeight: 700,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          Personal
        </button>
        <button
          type="button"
          onClick={() => setTab('horario')}
          style={{
            padding: '8px 16px',
            borderRadius: '999px',
            border: 'none',
            backgroundColor: tab === 'horario' ? segActive : 'transparent',
            color: tab === 'horario' ? textPrimary : textSecondary,
            fontWeight: 700,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          Horario
        </button>
      </div>

      {tab === 'personal' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: textPrimary }}>Personal</div>
          <section
            style={{
              backgroundColor: cardBg,
              border: `1px solid ${border}`,
              borderRadius: '18px',
              padding: '6px 22px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                padding: '16px 0',
                borderBottom: `1px solid ${border}`,
              }}
            >
              <span style={{ color: textSecondary, fontSize: '14px', fontWeight: 600 }}>
                Nombre de usuario
              </span>
              {editing ? (
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${border}`,
                    backgroundColor: segBg,
                    color: textPrimary,
                    fontSize: '14px',
                  }}
                />
              ) : (
                <span style={{ color: textPrimary, fontSize: '14px', fontWeight: 600 }}>
                  {username}
                </span>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                padding: '16px 0',
                borderBottom: `1px solid ${border}`,
              }}
            >
              <span style={{ color: textSecondary, fontSize: '14px', fontWeight: 600 }}>
                Correo electrónico
              </span>
              <span style={{ color: textPrimary, fontSize: '14px', fontWeight: 600 }}>
                {member.email}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                padding: '16px 0',
              }}
            >
              <span style={{ color: textSecondary, fontSize: '14px', fontWeight: 600 }}>
                Número de teléfono
              </span>
              {editing ? (
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+57 300 000 0000"
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${border}`,
                    backgroundColor: segBg,
                    color: textPrimary,
                    fontSize: '14px',
                  }}
                />
              ) : (
                <span style={{ color: phone ? textPrimary : textSecondary, fontSize: '14px', fontWeight: 600 }}>
                  {phone || 'No registrado'}
                </span>
              )}
            </div>
          </section>
        </div>
      ) : (
        <section
          style={{
            backgroundColor: cardBg,
            border: `1px solid ${border}`,
            borderRadius: '18px',
            padding: '18px 22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: textPrimary }}>
              Bloqueos de disponibilidad ({memberBlocks.length})
            </div>
            {canEdit && onOpenBlockModal && (
              <button
                type="button"
                onClick={onOpenBlockModal}
                style={{
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  padding: '7px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                + Nuevo bloqueo
              </button>
            )}
          </div>

          {memberBlocks.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: textSecondary }}>
              Sin bloqueos registrados para este miembro.
            </p>
          ) : (
            memberBlocks.map((b) => (
              <div
                key={b.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  backgroundColor: segBg,
                  border: `1px solid ${border}`,
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: textPrimary }}>{b.reason}</div>
                  <div style={{ fontSize: '12px', color: textSecondary }}>
                    {b.startDate === b.endDate ? b.startDate : `${b.startDate} → ${b.endDate}`} ·{' '}
                    {b.allDay ? 'Todo el día' : `${b.startTime || '08:00'} - ${b.endTime || '12:00'}`}
                  </div>
                </div>
                {canEdit && onDeleteBlock && (
                  <button
                    type="button"
                    onClick={() => onDeleteBlock(b.id)}
                    style={{
                      background: 'transparent',
                      border: `1px solid ${border}`,
                      color: textSecondary,
                      borderRadius: '7px',
                      padding: '5px 9px',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    Quitar
                  </button>
                )}
              </div>
            ))
          )}
        </section>
      )}
    </form>
  );
}