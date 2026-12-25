'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: 'director' | 'musico';
  created_at: string;
}

interface AdminUsersModalProps {
  theme?: 'light' | 'dark';
}

export function AdminUsersModal({ theme = 'light' }: AdminUsersModalProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Crear usuario
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'director' | 'musico'>('musico');
  const [creating, setCreating] = useState(false);

  // Editar usuario
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<'director' | 'musico'>('musico');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const loadUsers = async (search = query) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudieron cargar los usuarios');
      setUsers(data.users ?? []);
      setTotal(Number(data.total ?? (data.users?.length ?? 0)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar usuarios');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void loadUsers(query);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo crear el usuario');
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('musico');
      setFeedback(`Usuario "${data.user.email}" creado.`);
      await loadUsers(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear usuario');
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (u: AdminUserRow) => {
    setEditingId(u.id);
    setEditName(u.name);
    setEditRole(u.role);
    setEditPassword('');
    setFeedback(null);
    setError(null);
  };

  const handleSaveEdit = async (id: string) => {
    setSavingEdit(true);
    setError(null);
    setFeedback(null);
    try {
      const payload: { name: string; role: 'director' | 'musico'; password?: string } = {
        name: editName.trim(),
        role: editRole,
      };
      if (editPassword.trim()) payload.password = editPassword;

      const res = await fetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar el usuario');
      setEditingId(null);
      setEditPassword('');
      setFeedback(`Usuario "${data.user.email}" actualizado.`);
      await loadUsers(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al actualizar usuario');
    } finally {
      setSavingEdit(false);
    }
  };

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

  const modal = open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Administración de usuarios"
      onClick={() => setOpen(false)}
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
        overflowY: 'auto',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '860px',
          maxHeight: '88vh',
          backgroundColor: palette.bg,
          color: palette.text,
          border: `1px solid ${palette.border}`,
          borderRadius: '18px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>
              Usuarios registrados ({total})
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: palette.muted }}>
              Panel exclusivo de moderadores: consulta el conteo real, crea cuentas y edita rol o contraseña.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              backgroundColor: palette.surface,
              color: palette.text,
              border: `1px solid ${palette.border}`,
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

        <form
          onSubmit={handleCreate}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '8px',
            backgroundColor: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: '12px',
            padding: '12px',
          }}
        >
          <input
            placeholder="Nombre *"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
            style={{ padding: '8px 10px', borderRadius: '8px', border: `1px solid ${palette.border}`, backgroundColor: palette.bg, color: palette.text, fontSize: '13px' }}
          />
          <input
            type="email"
            placeholder="Correo *"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
            style={{ padding: '8px 10px', borderRadius: '8px', border: `1px solid ${palette.border}`, backgroundColor: palette.bg, color: palette.text, fontSize: '13px' }}
          />
          <input
            type="password"
            placeholder="Contraseña (min 6) *"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            style={{ padding: '8px 10px', borderRadius: '8px', border: `1px solid ${palette.border}`, backgroundColor: palette.bg, color: palette.text, fontSize: '13px' }}
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as 'director' | 'musico')}
            style={{ padding: '8px 10px', borderRadius: '8px', border: `1px solid ${palette.border}`, backgroundColor: palette.bg, color: palette.text, fontSize: '13px' }}
          >
            <option value="musico">Músico</option>
            <option value="director">Director</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            style={{
              backgroundColor: '#4f46e5',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: creating ? 'not-allowed' : 'pointer',
            }}
          >
            {creating ? 'Creando...' : '+ Crear usuario'}
          </button>
        </form>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar usuario por nombre o correo..."
          style={{
            padding: '9px 12px',
            borderRadius: '10px',
            border: `1px solid ${palette.border}`,
            backgroundColor: palette.surface,
            color: palette.text,
            fontSize: '13px',
          }}
        />

        {feedback && <div style={{ color: '#15803d', fontSize: '12px', fontWeight: 700 }}>{feedback}</div>}
        {error && <div style={{ color: '#dc2626', fontSize: '12px', fontWeight: 700 }}>{error}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <p style={{ color: palette.muted, fontSize: '13px' }}>Cargando usuarios...</p>
          ) : users.length === 0 ? (
            <p style={{ color: palette.muted, fontSize: '13px' }}>No hay usuarios que coincidan.</p>
          ) : (
            users.map((u) => {
              const isEditing = editingId === u.id;
              return (
                <div
                  key={u.id}
                  style={{
                    backgroundColor: palette.surface,
                    border: `1px solid ${palette.border}`,
                    borderRadius: '12px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  {isEditing ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px', alignItems: 'center' }}>
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        style={{ padding: '7px 9px', borderRadius: '8px', border: `1px solid ${palette.border}`, backgroundColor: palette.bg, color: palette.text, fontSize: '13px' }}
                      />
                      <select
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value as 'director' | 'musico')}
                        style={{ padding: '7px 9px', borderRadius: '8px', border: `1px solid ${palette.border}`, backgroundColor: palette.bg, color: palette.text, fontSize: '13px' }}
                      >
                        <option value="musico">Músico</option>
                        <option value="director">Director</option>
                      </select>
                      <input
                        type="password"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="Nueva contraseña (opcional)"
                        style={{ padding: '7px 9px', borderRadius: '8px', border: `1px solid ${palette.border}`, backgroundColor: palette.bg, color: palette.text, fontSize: '13px' }}
                      />
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEdit(u.id)}
                          style={{ backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '8px', padding: '7px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          style={{ backgroundColor: palette.bg, color: palette.text, border: `1px solid ${palette.border}`, borderRadius: '8px', padding: '7px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <strong style={{ fontSize: '14px' }}>{u.name}</strong>
                        <span style={{ marginLeft: '8px', fontSize: '12px', color: palette.muted }}>
                          {u.email} · <strong>{u.role === 'director' ? 'Director' : 'Músico'}</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEdit(u)}
                        style={{
                          backgroundColor: palette.bg,
                          color: palette.text,
                          border: `1px solid ${palette.border}`,
                          borderRadius: '8px',
                          padding: '6px 10px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Editar
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          backgroundColor: '#fef3c7',
          color: '#92400e',
          border: '1px solid #fcd34d',
          padding: '10px 14px',
          borderRadius: '9px',
          cursor: 'pointer',
          fontWeight: 700,
          fontSize: '13px',
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
        }}
      >
        Admin usuarios
      </button>
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}