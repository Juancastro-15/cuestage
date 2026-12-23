'use client';

import React, { useEffect, useState } from 'react';
import type { ResolvedTheme } from '@/hooks/useCueStageSettings';
import { INVITABLE_ROLES, ROLE_LABELS, type GroupRole } from '@/lib/group-permissions';
import { RolesPermissionsModal } from '@/components/RolesPermissionsModal';

interface InviteMemberModalProps {
  open: boolean;
  theme: ResolvedTheme;
  groupId: string;
  onClose: () => void;
  onInvited: (payload: { pending: boolean; message: string }) => void;
}

export function InviteMemberModal({
  open,
  theme,
  groupId,
  onClose,
  onInvited,
}: InviteMemberModalProps) {
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState<GroupRole>('miembro');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [permissionsOpen, setPermissionsOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !permissionsOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, permissionsOpen, onClose]);

  if (!open) return null;

  const isDark = theme === 'dark';
  const cardBg = isDark ? '#111827' : '#ffffff';
  const border = isDark ? '#1f2937' : '#cbd5e1';
  const activeBorder = '#2563eb';
  const activeBg = isDark ? 'rgba(37, 99, 235, 0.14)' : '#eff6ff';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim()) return;
    setSubmitting(true);
    setError('');

    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(groupId)}/invitations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'No se pudo enviar la invitación');
        return;
      }

      setIdentifier('');
      setRole('miembro');
      onInvited({
        pending: Boolean(data.pending),
        message:
          data.message ||
          `Se agregó a ${data.member?.name ?? 'el miembro'} como ${ROLE_LABELS[role]}`,
      });
      onClose();
    } catch {
      setError('Error de red al invitar');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Invitar miembro"
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.5)',
          display: 'grid',
          placeItems: 'center',
          padding: '16px',
          zIndex: 110,
        }}
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: '460px',
            backgroundColor: cardBg,
            color: textPrimary,
            borderRadius: '20px',
            padding: '24px',
            border: `1px solid ${border}`,
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.3)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>Invitar</h2>
            <button
              type="button"
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', color: textSecondary, fontSize: '22px', cursor: 'pointer' }}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: textSecondary }}>
                Correo o nombre de usuario
              </label>
              <input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="correo@ejemplo.com o usuario_123"
                required
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: `1.5px solid ${activeBorder}`,
                  backgroundColor: isDark ? '#0b1220' : '#ffffff',
                  color: textPrimary,
                  fontSize: '15px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: textSecondary }}>
                Rol
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                {INVITABLE_ROLES.map((r) => {
                  const selected = role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '13px 14px',
                        borderRadius: '12px',
                        border: `1.5px solid ${selected ? activeBorder : border}`,
                        backgroundColor: selected ? activeBg : 'transparent',
                        color: textPrimary,
                        fontWeight: 600,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      <span>{ROLE_LABELS[r]}</span>
                      <span
                        style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '999px',
                          border: `2px solid ${selected ? activeBorder : textSecondary}`,
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {selected && (
                          <span
                            style={{
                              width: '9px',
                              height: '9px',
                              borderRadius: '999px',
                              backgroundColor: activeBorder,
                            }}
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPermissionsOpen(true)}
              style={{
                alignSelf: 'flex-start',
                background: 'transparent',
                border: 'none',
                padding: 0,
                color: '#2563eb',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Ver permisos de roles ›
            </button>

            {error && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  backgroundColor: '#fef2f2',
                  color: '#b91c1c',
                  fontSize: '13px',
                }}
              >
                {error}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '10px 14px',
                  borderRadius: '11px',
                  border: `1px solid ${border}`,
                  backgroundColor: isDark ? '#0b1220' : '#f1f5f9',
                  color: textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar <span style={{ fontSize: '11px', opacity: 0.7 }}>Esc</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{
                  padding: '10px 18px',
                  borderRadius: '11px',
                  border: 'none',
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                }}
              >
                {submitting ? 'Invitando...' : 'Invitar ↵'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <RolesPermissionsModal
        open={permissionsOpen}
        theme={theme}
        onClose={() => setPermissionsOpen(false)}
      />
    </>
  );
}