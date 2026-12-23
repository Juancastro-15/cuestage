'use client';

import React from 'react';
import type { ResolvedTheme } from '@/hooks/useCueStageSettings';
import {
  GROUP_ROLES,
  PERMISSION_SECTIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
} from '@/lib/group-permissions';

interface RolesPermissionsModalProps {
  open: boolean;
  theme: ResolvedTheme;
  onClose: () => void;
}

export function RolesPermissionsModal({ open, theme, onClose }: RolesPermissionsModalProps) {
  if (!open) return null;

  const isDark = theme === 'dark';
  const bg = isDark ? '#0f172a' : '#ffffff';
  const border = isDark ? '#1e293b' : '#e2e8f0';
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';
  const highlightCol = isDark ? 'rgba(37, 99, 235, 0.14)' : '#eff6ff';
  const badgeBg = isDark ? '#172554' : '#e0f2fe';
  const badgeText = isDark ? '#93c5fd' : '#0284c7';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Roles y Permisos"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
        zIndex: 120,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '900px',
          maxHeight: '88vh',
          backgroundColor: bg,
          color: textPrimary,
          border: `1px solid ${border}`,
          borderRadius: '20px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 22px',
            borderBottom: `1px solid ${border}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver"
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '999px',
                border: '2px solid #2563eb',
                background: 'transparent',
                color: '#2563eb',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ‹
            </button>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>Roles y Permisos</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              background: 'transparent',
              border: 'none',
              color: textSecondary,
              fontSize: '22px',
              cursor: 'pointer',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </header>

        <div style={{ overflow: 'auto', padding: '18px 22px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '680px', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${border}` }}>
                <th style={{ textAlign: 'left', padding: '10px 8px', color: textSecondary }}>Permiso</th>
                {GROUP_ROLES.map((role, idx) => (
                  <th
                    key={role}
                    style={{
                      padding: '10px 8px',
                      textAlign: 'center',
                      backgroundColor: idx === GROUP_ROLES.length - 1 ? highlightCol : 'transparent',
                      borderTopLeftRadius: idx === GROUP_ROLES.length - 1 ? '10px' : 0,
                      borderTopRightRadius: idx === GROUP_ROLES.length - 1 ? '10px' : 0,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '4px 9px',
                        borderRadius: '8px',
                        backgroundColor: badgeBg,
                        color: badgeText,
                        fontSize: '11px',
                        fontWeight: 800,
                      }}
                    >
                      {ROLE_LABELS[role].toUpperCase()}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {PERMISSION_SECTIONS.map((sec) => (
                <React.Fragment key={sec.section}>
                  <tr>
                    <td
                      colSpan={GROUP_ROLES.length + 1}
                      style={{
                        padding: '14px 8px 6px',
                        fontSize: '12px',
                        fontWeight: 700,
                        color: textSecondary,
                      }}
                    >
                      {sec.section}
                    </td>
                  </tr>
                  {sec.rows.map((row) => (
                    <tr key={row.key} style={{ borderBottom: `1px solid ${border}` }}>
                      <td style={{ padding: '12px 8px', fontWeight: 600 }}>{row.label}</td>
                      {GROUP_ROLES.map((role, idx) => {
                        const allowed = ROLE_PERMISSIONS[row.key][role];
                        return (
                          <td
                            key={role}
                            style={{
                              padding: '12px 8px',
                              textAlign: 'center',
                              fontWeight: 800,
                              color: allowed ? '#16a34a' : '#dc2626',
                              backgroundColor: idx === GROUP_ROLES.length - 1 ? highlightCol : 'transparent',
                            }}
                          >
                            {allowed ? '✓' : '✕'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}