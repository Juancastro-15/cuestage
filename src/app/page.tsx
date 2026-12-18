'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AdminUsersModal } from '@/components/AdminUsersModal';
import { ChordEditorToolbar } from '@/components/ChordEditorToolbar';
import { ChordProRenderer } from '@/components/ChordProRenderer';
import { LibraryModal } from '@/components/LibraryModal';
import { SettingsModal } from '@/components/SettingsModal';
import { SubmitToLibraryModal } from '@/components/SubmitToLibraryModal';
import { TunerDrawer } from '@/components/TunerDrawer';
import { type ResolvedTheme, useCueStageSettings } from '@/hooks/useCueStageSettings';
import { transposeChordPro } from '@/lib/transpose';

const MUSICAL_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

type UserRole = 'director' | 'musico';
type AuthMode = 'login' | 'register';

interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

interface GroupSummary {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  my_role: UserRole;
  member_count: number;
}

interface GroupMemberItem {
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  joined_at: string;
}

interface SetlistSummary {
  id: string;
  name: string;
  event_date: string | null;
  notes: string | null;
  song_count: number;
  group_id?: string | null;
}

interface SetlistItemView {
  item_id: string;
  position: number;
  song_id: string;
  title: string;
  artist: string | null;
  original_key: string;
  effective_key: string;
  effective_bpm: number | null;
  time_signature: string;
  director_cues: string | null;
  general_notes: string | null;
  content_chordpro: string;
}

interface SongRecord {
  id: string;
  title: string;
  artist: string | null;
  original_key: string;
  bpm: number | null;
  time_signature: string;
  content_chordpro: string;
  general_notes: string | null;
  source_global_song_id?: string | null;
}

function getThemePalette(theme: ResolvedTheme) {
  const isDark = theme === 'dark';

  return {
    isDark,
    pageBg: isDark ? '#090d16' : '#f4f6fa',
    loginBg: isDark
      ? 'radial-gradient(circle at top, rgba(99, 102, 241, 0.18), transparent 60%), #090d16'
      : 'radial-gradient(circle at top, rgba(79, 70, 229, 0.08), transparent 60%), #f1f5f9',
    textPrimary: isDark ? '#f8fafc' : '#0f172a',
    textSecondary: isDark ? '#94a3b8' : '#64748b',
    textMuted: isDark ? '#cbd5e1' : '#334155',
    cardStyle: {
      backgroundColor: isDark ? '#111827' : '#ffffff',
      border: isDark ? '1px solid #1f2937' : '1px solid #e2e8f0',
      borderRadius: '16px',
      boxShadow: isDark
        ? '0 10px 30px rgba(0, 0, 0, 0.35)'
        : '0 4px 20px rgba(15, 23, 42, 0.04)',
    } as React.CSSProperties,
    inputStyle: {
      width: '100%',
      minWidth: 0,
      padding: '10px 12px',
      borderRadius: '10px',
      backgroundColor: isDark ? '#0b1220' : '#f8fafc',
      color: isDark ? '#f8fafc' : '#0f172a',
      border: isDark ? '1px solid #334155' : '1px solid #cbd5e1',
      fontSize: '14px',
    } as React.CSSProperties,
    subtleSurface: isDark ? '#0b1220' : '#f8fafc',
    borderColor: isDark ? '#1f2937' : '#e2e8f0',
    pillBg: isDark ? '#1e1b4b' : '#eef2ff',
    pillBorder: isDark ? '#4338ca' : '#c7d2fe',
    pillText: isDark ? '#c7d2fe' : '#4338ca',
    segmentedBg: isDark ? '#0b1220' : '#f1f5f9',
    segmentedActiveBg: isDark ? '#1e293b' : '#ffffff',
    secondaryBtnBg: isDark ? '#111827' : '#ffffff',
    secondaryBtnBorder: isDark ? '#334155' : '#cbd5e1',
    secondaryBtnText: isDark ? '#e2e8f0' : '#0f172a',
    newSongBtnBg: isDark ? '#1e1b4b' : '#eef2ff',
    newSongBtnText: isDark ? '#c7d2fe' : '#3730a3',
    newSongBtnBorder: isDark ? '#3730a3' : '#c7d2fe',
    codeBg: isDark ? '#1e293b' : '#f1f5f9',
    codeText: isDark ? '#e2e8f0' : '#334155',
    statusText: isDark ? '#4ade80' : '#15803d',
    errorBg: isDark ? '#450a0a' : '#fef2f2',
    errorBorder: isDark ? '#991b1b' : '#fecaca',
    errorText: isDark ? '#fca5a5' : '#b91c1c',
    cueBg: isDark ? '#292104' : '#fffbeb',
    cueBorder: isDark ? '#854d0e' : '#fde68a',
    cueText: isDark ? '#fef08a' : '#92400e',
    activeSetlistBg: isDark ? '#1e1b4b' : '#eef2ff',
    activeItemBg: isDark ? '#292104' : '#fffbeb',
    keyBadgeBg: isDark ? '#292104' : '#fef3c7',
    keyBadgeText: isDark ? '#fde047' : '#92400e',
    keyBadgeBorder: isDark ? '#ca8a04' : '#f59e0b',
    stageBtnBg: isDark ? '#facc15' : '#0f172a',
    stageBtnText: isDark ? '#090d16' : '#facc15',
    linkColor: isDark ? '#818cf8' : '#4f46e5',
  };
}

export default function CueStageHomePage() {
  const { settings, resolvedTheme, updateSetting, resetSettings } = useCueStageSettings();
  const palette = useMemo(() => getThemePalette(resolvedTheme), [resolvedTheme]);

  const [user, setUser] = useState<SessionUser | null>(null);
  const [isReviewer, setIsReviewer] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [registerName, setRegisterName] = useState<string>('');
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginError, setLoginError] = useState<string>('');
  const [loggingIn, setLoggingIn] = useState<boolean>(false);

  // Grupos y miembros
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [showGroupsPanel, setShowGroupsPanel] = useState<boolean>(false);
  const [members, setMembers] = useState<GroupMemberItem[]>([]);
  const [newGroupName, setNewGroupName] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [groupFeedback, setGroupFeedback] = useState<string>('');

  // Setlists y repertorio
  const [setlists, setSetlists] = useState<SetlistSummary[]>([]);
  const [selectedSetlistId, setSelectedSetlistId] = useState<string>('');
  const [items, setItems] = useState<SetlistItemView[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [songs, setSongs] = useState<SongRecord[]>([]);

  const [stageMode, setStageMode] = useState<boolean>(false);
  const [stageForceDark, setStageForceDark] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(settings.stageFontSize);
  const [liveKeyOverride, setLiveKeyOverride] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Formulario nuevo setlist
  const [newSetlistName, setNewSetlistName] = useState('');
  const [newSetlistDate, setNewSetlistDate] = useState('');

  // Formulario agregar canción al setlist
  const [songToAddId, setSongToAddId] = useState('');
  const [targetKeyInput, setTargetKeyInput] = useState('');
  const [bpmOverrideInput, setBpmOverrideInput] = useState('');
  const [cuesInput, setCuesInput] = useState('');

  // Formulario nueva canción ChordPro
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newOriginalKey, setNewOriginalKey] = useState('G');
  const [newBpm, setNewBpm] = useState('72');
  const [newChordPro, setNewChordPro] = useState(
    '[G]Aquí estamos [Em7]hoy\n[C]Rindiendo todo [D]el ser'
  );
  const [showNewSongForm, setShowNewSongForm] = useState(false);
  const [showSongPreview, setShowSongPreview] = useState(settings.showSongPreviewByDefault);
  const chordTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setShowSongPreview(settings.showSongPreviewByDefault);
  }, [settings.showSongPreviewByDefault]);

  // Wake Lock en Stage Mode cuando está habilitado en Ajustes
  useEffect(() => {
    if (!stageMode || !settings.keepScreenAwake || typeof navigator === 'undefined') {
      return;
    }

    let sentinel: { release?: () => Promise<void> } | null = null;
    let active = true;

    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
    };

    const requestLock = async () => {
      try {
        if (!nav.wakeLock) return;
        const lock = await nav.wakeLock.request('screen');
        if (!active) {
          await lock.release?.();
          return;
        }
        sentinel = lock;
      } catch {
        // Ignorar si el navegador o el estado actual no permiten Wake Lock
      }
    };

    requestLock();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      sentinel?.release?.().catch(() => {});
    };
  }, [stageMode, settings.keepScreenAwake]);

  function openStageMode() {
    setStageForceDark(settings.stageDefaultMode === 'dark');
    setFontSize(settings.stageFontSize);
    setStageMode(true);
  }

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  const effectiveRole: UserRole = activeGroup?.my_role ?? user?.role ?? 'musico';
  const isDirector = effectiveRole === 'director';

  async function loadGroupMembers(groupId: string) {
    if (!groupId) {
      setMembers([]);
      return;
    }
    const res = await fetch(`/api/groups/${groupId}/members`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setMembers(data.members ?? []);
    }
  }

  async function loadGroupContent(groupId: string, preferredSetlistId?: string) {
    if (!groupId) {
      setSetlists([]);
      setSelectedSetlistId('');
      setItems([]);
      setSongs([]);
      return;
    }

    const [setlistsRes, songsRes] = await Promise.all([
      fetch(`/api/setlists?groupId=${encodeURIComponent(groupId)}`, { cache: 'no-store' }),
      fetch(`/api/songs?groupId=${encodeURIComponent(groupId)}`, { cache: 'no-store' }),
    ]);

    if (songsRes.ok) {
      const sData = await songsRes.json();
      const loadedSongs: SongRecord[] = sData.songs ?? [];
      setSongs(loadedSongs);
      setSongToAddId((prev) =>
        prev && loadedSongs.some((s) => s.id === prev) ? prev : loadedSongs[0]?.id ?? ''
      );
    }

    if (setlistsRes.ok) {
      const slData = await setlistsRes.json();
      const list: SetlistSummary[] = slData.setlists ?? [];
      setSetlists(list);

      const targetId =
        preferredSetlistId && list.some((s) => s.id === preferredSetlistId)
          ? preferredSetlistId
          : list[0]?.id || '';

      if (targetId) {
        await loadSetlistDetail(targetId);
      } else {
        setSelectedSetlistId('');
        setItems([]);
      }
    }
  }

  async function loadGroupsAndInit(preferredGroupId?: string, preferredSetlistId?: string) {
    const res = await fetch('/api/groups', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const list: GroupSummary[] = data.groups ?? [];
    setGroups(list);

    const nextGroupId =
      preferredGroupId && list.some((g) => g.id === preferredGroupId)
        ? preferredGroupId
        : selectedGroupId && list.some((g) => g.id === selectedGroupId)
          ? selectedGroupId
          : list[0]?.id || '';

    setSelectedGroupId(nextGroupId);
    if (nextGroupId) {
      await Promise.all([
        loadGroupContent(nextGroupId, preferredSetlistId),
        loadGroupMembers(nextGroupId),
      ]);
    } else {
      setSetlists([]);
      setSelectedSetlistId('');
      setItems([]);
      setSongs([]);
      setMembers([]);
    }
  }

  async function handleSelectGroup(groupId: string) {
    setSelectedGroupId(groupId);
    setSelectedIndex(0);
    setLiveKeyOverride(null);
    setGroupFeedback('');
    await Promise.all([loadGroupContent(groupId), loadGroupMembers(groupId)]);
  }

  async function loadSetlistDetail(id: string) {
    setSelectedSetlistId(id);
    setLiveKeyOverride(null);
    const res = await fetch(`/api/setlists/${id}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items ?? []);
      setSelectedIndex(0);
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            setIsReviewer(Boolean(data.isReviewer));
            await loadGroupsAndInit();
          } else {
            setIsReviewer(false);
          }
        }
      } finally {
        setAuthLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'No se pudo iniciar sesión');
        return;
      }
      setUser(data.user);
      setLoginPassword('');
      setStatusMessage(`Bienvenido, ${data.user.name}`);

      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      if (meRes.ok) {
        const meData = await meRes.json();
        setIsReviewer(Boolean(meData.isReviewer));
      }

      await loadGroupsAndInit();
    } catch {
      setLoginError('Error de conexión al iniciar sesión');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: registerName.trim(),
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'No se pudo crear la cuenta');
        return;
      }
      setUser(data.user);
      setRegisterName('');
      setLoginPassword('');
      setStatusMessage(`Cuenta creada. ¡Bienvenido, ${data.user.name}!`);

      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      if (meRes.ok) {
        const meData = await meRes.json();
        setIsReviewer(Boolean(meData.isReviewer));
      }

      await loadGroupsAndInit(data.defaultGroup?.id);
    } catch {
      setLoginError('Error de conexión al registrarse');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setIsReviewer(false);
    setStageMode(false);
    setStageForceDark(false);
    setGroups([]);
    setSelectedGroupId('');
    setMembers([]);
    setItems([]);
    setSetlists([]);
    setSelectedSetlistId('');
    setStatusMessage('');
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setGroupFeedback('');

    const res = await fetch('/api/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newGroupName.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setGroupFeedback(data.error || 'No se pudo crear el grupo');
      return;
    }

    setNewGroupName('');
    setGroupFeedback(`Grupo "${data.group.name}" creado como Director`);
    await loadGroupsAndInit(data.group.id);
  }

  async function handleJoinGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setGroupFeedback('');

    const res = await fetch('/api/groups/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_code: joinCodeInput.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setGroupFeedback(data.error || 'No se pudo unir al grupo');
      return;
    }

    setJoinCodeInput('');
    setGroupFeedback(`Te uniste a "${data.group.name}" como Músico`);
    await loadGroupsAndInit(data.group.id);
  }

  async function handleChangeMemberRole(memberUserId: string, nextRole: UserRole) {
    if (!selectedGroupId) return;
    setGroupFeedback('');

    const res = await fetch(`/api/groups/${selectedGroupId}/members`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ member_user_id: memberUserId, role: nextRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      setGroupFeedback(data.error || 'No se pudo actualizar el rol');
      return;
    }

    setGroupFeedback('Rol actualizado en el grupo');
    await Promise.all([loadGroupMembers(selectedGroupId), loadGroupsAndInit(selectedGroupId)]);
  }

  const activeItem = items[selectedIndex] ?? null;
  const activeSongRecord = useMemo(
    () => (activeItem ? songs.find((s) => s.id === activeItem.song_id) ?? null : null),
    [activeItem, songs]
  );

  const displayedChordPro = useMemo(() => {
    if (!activeItem) return '';
    if (!liveKeyOverride || liveKeyOverride === activeItem.effective_key) {
      return activeItem.content_chordpro;
    }
    return transposeChordPro(
      activeItem.content_chordpro,
      activeItem.effective_key,
      liveKeyOverride
    );
  }, [activeItem, liveKeyOverride]);

  const displayedKey = activeItem ? liveKeyOverride || activeItem.effective_key : 'C';

  async function handleCreateSetlist(e: React.FormEvent) {
    e.preventDefault();
    if (!newSetlistName.trim() || !isDirector || !selectedGroupId) return;

    const res = await fetch('/api/setlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newSetlistName.trim(),
        event_date: newSetlistDate || null,
        group_id: selectedGroupId,
      }),
    });

    if (res.ok) {
      const created = await res.json();
      setNewSetlistName('');
      setNewSetlistDate('');
      setStatusMessage('Setlist creado');
      await loadGroupContent(selectedGroupId, created.setlist.id);
    }
  }

  async function handleAddSongToSetlist(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSetlistId || !songToAddId || !isDirector) return;

    const res = await fetch(`/api/setlists/${selectedSetlistId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        song_id: songToAddId,
        target_key: targetKeyInput.trim() || null,
        bpm_override: bpmOverrideInput ? Number(bpmOverrideInput) : null,
        director_cues: cuesInput.trim() || null,
      }),
    });

    if (res.ok) {
      setTargetKeyInput('');
      setBpmOverrideInput('');
      setCuesInput('');
      setStatusMessage('Canción agregada al setlist');
      await Promise.all([
        loadSetlistDetail(selectedSetlistId),
        loadGroupContent(selectedGroupId, selectedSetlistId),
      ]);
    }
  }

  async function handleCreateSong(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newChordPro.trim() || !isDirector || !selectedGroupId) return;

    const res = await fetch('/api/songs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTitle.trim(),
        artist: newArtist.trim() || null,
        original_key: newOriginalKey,
        bpm: newBpm ? Number(newBpm) : null,
        content_chordpro: newChordPro,
        group_id: selectedGroupId,
      }),
    });

    if (res.ok) {
      const created = await res.json();
      setNewTitle('');
      setNewArtist('');
      setShowNewSongForm(false);
      setStatusMessage(`Canción "${created.song.title}" guardada`);
      await loadGroupContent(selectedGroupId, selectedSetlistId);
      setSongToAddId(created.song.id);
    }
  }

  if (authLoading) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          backgroundColor: palette.pageBg,
          color: palette.textSecondary,
        }}
      >
        Cargando CueStage...
      </main>
    );
  }

  // Pantalla de Login / Registro
  if (!user) {
    const isRegister = authMode === 'register';

    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: '24px',
          background: palette.loginBg,
          color: palette.textPrimary,
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '420px',
            ...palette.cardStyle,
            padding: '28px',
            boxShadow: palette.isDark
              ? '0 24px 55px rgba(0, 0, 0, 0.55)'
              : '0 20px 45px rgba(15, 23, 42, 0.08)',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '0.1em',
              color: palette.pillText,
              backgroundColor: palette.pillBg,
              border: `1px solid ${palette.pillBorder}`,
              padding: '4px 10px',
              borderRadius: '999px',
              marginBottom: '12px',
            }}
          >
            CUESTAGE · LIVE & REHEARSAL
          </div>

          <h1 style={{ margin: '0 0 6px', fontSize: '26px', fontWeight: 800, color: palette.textPrimary }}>
            {isRegister ? 'Crear cuenta' : 'Iniciar sesión'}
          </h1>
          <p style={{ margin: '0 0 18px', color: palette.textSecondary, fontSize: '14px' }}>
            {isRegister
              ? 'Al registrarte obtendrás tu propio grupo como Director y podrás unirte a otros grupos.'
              : 'Entra con tu correo y contraseña para gestionar o leer setlists.'}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '6px',
              backgroundColor: palette.segmentedBg,
              padding: '4px',
              borderRadius: '10px',
              border: `1px solid ${palette.borderColor}`,
              marginBottom: '18px',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setLoginError('');
              }}
              style={{
                padding: '8px',
                borderRadius: '7px',
                border: 'none',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
                backgroundColor: !isRegister ? palette.segmentedActiveBg : 'transparent',
                color: !isRegister ? palette.textPrimary : palette.textSecondary,
                boxShadow: !isRegister ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
              }}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setLoginError('');
              }}
              style={{
                padding: '8px',
                borderRadius: '7px',
                border: 'none',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
                backgroundColor: isRegister ? palette.segmentedActiveBg : 'transparent',
                color: isRegister ? palette.textPrimary : palette.textSecondary,
                boxShadow: isRegister ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
              }}
            >
              Crear cuenta
            </button>
          </div>

          <form
            onSubmit={isRegister ? handleRegister : handleLogin}
            style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
          >
            {isRegister && (
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: palette.textMuted,
                    marginBottom: '6px',
                  }}
                >
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={registerName}
                  onChange={(e) => setRegisterName(e.target.value)}
                  placeholder="Ej. Juan Castro"
                  required
                  style={palette.inputStyle}
                />
              </div>
            )}

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: palette.textMuted,
                  marginBottom: '6px',
                }}
              >
                Correo electrónico
              </label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                required
                style={palette.inputStyle}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: palette.textMuted,
                  marginBottom: '6px',
                }}
              >
                Contraseña
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder={isRegister ? 'Mínimo 6 caracteres' : '••••••••••••'}
                required
                style={palette.inputStyle}
              />
            </div>

            {!isRegister && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-4px' }}>
                <Link
                  href="/forgot-password"
                  style={{
                    fontSize: '13px',
                    fontWeight: 600,
                    color: palette.linkColor,
                    textDecoration: 'none',
                  }}
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
            )}

            {loginError && (
              <div
                style={{
                  backgroundColor: palette.errorBg,
                  border: `1px solid ${palette.errorBorder}`,
                  color: palette.errorText,
                  padding: '10px 12px',
                  borderRadius: '8px',
                  fontSize: '13px',
                }}
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              style={{
                marginTop: '4px',
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                border: 'none',
                padding: '12px 16px',
                borderRadius: '10px',
                fontWeight: 800,
                fontSize: '15px',
                cursor: loggingIn ? 'not-allowed' : 'pointer',
              }}
            >
              {loggingIn
                ? isRegister
                  ? 'Creando cuenta...'
                  : 'Entrando...'
                : isRegister
                  ? 'Crear mi cuenta'
                  : 'Entrar a CueStage'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // Stage Mode
  if (stageMode) {
    const isStageDark = stageForceDark || palette.isDark;
    const stageTheme: ResolvedTheme = isStageDark ? 'dark' : 'light';

    return (
      <main
        style={{
          minHeight: '100vh',
          backgroundColor: isStageDark ? '#000000' : '#ffffff',
          color: isStageDark ? '#ffffff' : '#0f172a',
          padding: '24px 32px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '24px',
        }}
      >
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            borderBottom: isStageDark ? '2px solid #27272a' : '2px solid #e2e8f0',
            paddingBottom: '16px',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '12px',
                color: isStageDark ? '#facc15' : '#b45309',
                fontWeight: 800,
                letterSpacing: '0.1em',
              }}
            >
              CUESTAGE · STAGE MODE · {activeGroup ? `${activeGroup.name.toUpperCase()} · ` : ''}
              {effectiveRole.toUpperCase()}
            </div>
            <h1 style={{ margin: '4px 0 0', fontSize: '32px', fontWeight: 800 }}>
              {activeItem ? `${activeItem.position}. ${activeItem.title}` : 'Sin canción seleccionada'}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div
              className="mono"
              style={{
                backgroundColor: isStageDark ? '#18181b' : '#fef3c7',
                border: isStageDark ? '2px solid #facc15' : '2px solid #d97706',
                color: isStageDark ? '#fde047' : '#92400e',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '22px',
                fontWeight: 800,
              }}
            >
              TONO: {displayedKey}
            </div>

            {settings.showBpmBadgeInStage && activeItem?.effective_bpm && (
              <div
                className="mono"
                style={{
                  backgroundColor: isStageDark ? '#18181b' : '#e0f2fe',
                  border: isStageDark ? '2px solid #38bdf8' : '2px solid #0284c7',
                  color: isStageDark ? '#7dd3fc' : '#0369a1',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  fontSize: '22px',
                  fontWeight: 800,
                }}
              >
                {activeItem.effective_bpm} BPM · {activeItem.time_signature}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: isStageDark ? '#111827' : '#f1f5f9',
                border: isStageDark ? '1px solid #27272a' : '1px solid #cbd5e1',
                padding: '6px 10px',
                borderRadius: '10px',
              }}
            >
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.max(16, f - 4))}
                style={{
                  padding: '8px 12px',
                  fontSize: '17px',
                  fontWeight: 700,
                  backgroundColor: isStageDark ? '#27272a' : '#ffffff',
                  color: isStageDark ? '#ffffff' : '#0f172a',
                  border: isStageDark ? 'none' : '1px solid #cbd5e1',
                  borderRadius: '7px',
                  cursor: 'pointer',
                }}
              >
                A-
              </button>
              <span
                className="mono"
                style={{
                  fontSize: '15px',
                  color: isStageDark ? '#d4d4d8' : '#334155',
                  minWidth: '46px',
                  textAlign: 'center',
                }}
              >
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.min(52, f + 4))}
                style={{
                  padding: '8px 12px',
                  fontSize: '17px',
                  fontWeight: 700,
                  backgroundColor: isStageDark ? '#27272a' : '#ffffff',
                  color: isStageDark ? '#ffffff' : '#0f172a',
                  border: isStageDark ? 'none' : '1px solid #cbd5e1',
                  borderRadius: '7px',
                  cursor: 'pointer',
                }}
              >
                A+
              </button>
            </div>

            <button
              type="button"
              onClick={() => setStageForceDark((v) => !v)}
              style={{
                backgroundColor: stageForceDark
                  ? '#facc15'
                  : isStageDark
                    ? '#18181b'
                    : '#f8fafc',
                color: stageForceDark ? '#090d16' : isStageDark ? '#e2e8f0' : '#0f172a',
                border: isStageDark ? '1px solid #3f3f46' : '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '10px 14px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {stageForceDark ? 'Tarima: Oscuro' : 'Tarima: Auto'}
            </button>

            <TunerDrawer variant={stageTheme} theme={stageTheme} forceDark={stageForceDark} />

            <button
              type="button"
              onClick={() => {
                setStageForceDark(false);
                setStageMode(false);
              }}
              style={{
                backgroundColor: '#dc2626',
                color: '#fff',
                border: 'none',
                borderRadius: '10px',
                padding: '11px 18px',
                fontSize: '15px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Salir Stage Mode
            </button>
          </div>
        </header>

        {settings.showDirectorCuesInStage && activeItem?.director_cues && (
          <div
            style={{
              backgroundColor: isStageDark ? '#292104' : '#fffbeb',
              borderLeft: '6px solid #facc15',
              padding: '14px 20px',
              borderRadius: '8px',
              fontSize: '22px',
              fontWeight: 700,
              color: isStageDark ? '#fef08a' : '#92400e',
            }}
          >
            CUE DIRECTOR: {activeItem.director_cues}
          </div>
        )}

        <section style={{ flex: 1, overflowY: 'auto', padding: '12px 0' }}>
          {activeItem ? (
            <ChordProRenderer
              chordpro={displayedChordPro}
              stageMode={isStageDark}
              theme={stageTheme}
              fontSizePx={fontSize}
            />
          ) : (
            <p style={{ fontSize: '22px', color: isStageDark ? '#a1a1aa' : '#64748b' }}>
              Selecciona una canción del setlist.
            </p>
          )}
        </section>

        <footer
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: isStageDark ? '2px solid #27272a' : '2px solid #e2e8f0',
            paddingTop: '16px',
            gap: '16px',
          }}
        >
          <button
            type="button"
            disabled={selectedIndex <= 0}
            onClick={() => {
              setLiveKeyOverride(null);
              setSelectedIndex((i) => Math.max(0, i - 1));
            }}
            style={{
              padding: '14px 24px',
              fontSize: '19px',
              fontWeight: 700,
              borderRadius: '10px',
              backgroundColor: isStageDark ? '#18181b' : '#f1f5f9',
              color: isStageDark ? '#ffffff' : '#0f172a',
              border: isStageDark ? '1px solid #3f3f46' : '1px solid #cbd5e1',
              opacity: selectedIndex <= 0 ? 0.35 : 1,
              cursor: selectedIndex <= 0 ? 'not-allowed' : 'pointer',
            }}
          >
            ← Anterior
          </button>

          <div style={{ fontSize: '18px', color: isStageDark ? '#a1a1aa' : '#64748b' }}>
            Canción {items.length ? selectedIndex + 1 : 0} de {items.length}
          </div>

          <button
            type="button"
            disabled={selectedIndex >= items.length - 1}
            onClick={() => {
              setLiveKeyOverride(null);
              setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
            }}
            style={{
              backgroundColor: '#16a34a',
              color: '#ffffff',
              border: 'none',
              padding: '14px 28px',
              fontSize: '19px',
              fontWeight: 800,
              borderRadius: '10px',
              opacity: selectedIndex >= items.length - 1 ? 0.35 : 1,
              cursor: selectedIndex >= items.length - 1 ? 'not-allowed' : 'pointer',
            }}
          >
            Siguiente →
          </button>
        </footer>
      </main>
    );
  }

  // Vista principal de estudio / ensayo
  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: palette.pageBg,
        color: palette.textPrimary,
        padding: '24px',
      }}
    >
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            marginBottom: '20px',
            padding: '16px 20px',
            ...palette.cardStyle,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, letterSpacing: '-0.02em', color: palette.textPrimary }}>
                CueStage
              </h1>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  backgroundColor: isDirector ? (palette.isDark ? '#292104' : '#fef3c7') : (palette.isDark ? '#082f49' : '#e0f2fe'),
                  color: isDirector ? (palette.isDark ? '#fde047' : '#92400e') : (palette.isDark ? '#7dd3fc' : '#0369a1'),
                  border: isDirector ? (palette.isDark ? '1px solid #a16207' : '1px solid #fcd34d') : (palette.isDark ? '1px solid #0369a1' : '1px solid #bae6fd'),
                }}
              >
                {isDirector ? 'DIRECTOR' : 'MÚSICO'}
              </span>
              <span style={{ fontSize: '13px', color: palette.textSecondary, fontWeight: 500 }}>
                {user.name}
              </span>

              {groups.length > 0 && (
                <select
                  value={selectedGroupId}
                  onChange={(e) => handleSelectGroup(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    backgroundColor: palette.subtleSurface,
                    color: palette.textPrimary,
                    border: `1px solid ${palette.secondaryBtnBorder}`,
                    fontSize: '13px',
                    fontWeight: 700,
                  }}
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.my_role === 'director' ? 'Director' : 'Músico'})
                    </option>
                  ))}
                </select>
              )}

              {activeGroup && (
                <span
                  className="mono"
                  style={{
                    fontSize: '12px',
                    color: palette.codeText,
                    backgroundColor: palette.codeBg,
                    border: `1px solid ${palette.borderColor}`,
                    padding: '4px 8px',
                    borderRadius: '6px',
                  }}
                >
                  Código: {activeGroup.invite_code}
                </span>
              )}
            </div>
            <p style={{ margin: '4px 0 0', color: palette.textSecondary, fontSize: '13px' }}>
              Repertorios por grupo, transposición ChordPro en tiempo real y señales de escenario
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
            {statusMessage && (
              <span style={{ fontSize: '13px', color: palette.statusText, fontWeight: 600 }}>
                {statusMessage}
              </span>
            )}

            {isReviewer && <AdminUsersModal theme={resolvedTheme} />}

            <button
              type="button"
              onClick={() => setShowGroupsPanel((v) => !v)}
              style={{
                backgroundColor: palette.secondaryBtnBg,
                color: palette.secondaryBtnText,
                border: `1px solid ${palette.secondaryBtnBorder}`,
                padding: '10px 14px',
                borderRadius: '9px',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '13px',
              }}
            >
              {showGroupsPanel ? 'Cerrar grupos' : 'Grupos y roles'}
            </button>

            {isDirector && (
              <button
                type="button"
                onClick={() => setShowNewSongForm((v) => !v)}
                style={{
                  backgroundColor: palette.newSongBtnBg,
                  color: palette.newSongBtnText,
                  border: `1px solid ${palette.newSongBtnBorder}`,
                  padding: '10px 14px',
                  borderRadius: '9px',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '13px',
                }}
              >
                {showNewSongForm ? 'Cerrar editor' : '+ Nueva canción'}
              </button>
            )}

            {selectedGroupId && (
              <LibraryModal
                groupId={selectedGroupId}
                isDirector={isDirector}
                setlists={setlists.map((sl) => ({
                  id: sl.id,
                  name: sl.name,
                  service_date: sl.event_date,
                }))}
                activeSetlistId={selectedSetlistId || null}
                theme={resolvedTheme}
                onAdopted={async ({ addedToSetlist }) => {
                  setStatusMessage(
                    addedToSetlist
                      ? 'Canción copiada al grupo y agregada al setlist'
                      : 'Canción copiada al repertorio del grupo'
                  );
                  await loadGroupContent(selectedGroupId, selectedSetlistId || undefined);
                  if (addedToSetlist && selectedSetlistId) {
                    await loadSetlistDetail(selectedSetlistId);
                  }
                }}
              />
            )}

            <TunerDrawer variant={resolvedTheme} theme={resolvedTheme} />

            <SettingsModal
              theme={resolvedTheme}
              settings={settings}
              userEmail={user.email}
              userName={user.name}
              groupName={activeGroup?.name ?? null}
              roleLabel={isDirector ? 'Director' : 'Músico'}
              onUpdate={updateSetting}
              onReset={resetSettings}
              onLogout={handleLogout}
            />

            <button
              type="button"
              onClick={openStageMode}
              style={{
                backgroundColor: palette.stageBtnBg,
                color: palette.stageBtnText,
                border: 'none',
                padding: '10px 18px',
                borderRadius: '9px',
                cursor: 'pointer',
                fontWeight: 800,
                fontSize: '13px',
              }}
            >
              Stage Mode
            </button>
          </div>
        </header>

        {/* Panel de Grupos, Código de Invitación y Roles de Miembros */}
        {showGroupsPanel && (
          <section
            style={{
              ...palette.cardStyle,
              padding: '20px',
              marginBottom: '24px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '20px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 }}>
              <form onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: palette.isDark ? '#fbbf24' : '#92400e' }}>
                  Crear nuevo grupo (serás Director)
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    placeholder="Nombre del grupo o banda"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    style={{ ...palette.inputStyle, flex: 1 }}
                  />
                  <button
                    type="submit"
                    style={{
                      backgroundColor: '#d97706',
                      color: '#ffffff',
                      border: 'none',
                      padding: '9px 14px',
                      borderRadius: '8px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Crear
                  </button>
                </div>
              </form>

              <form onSubmit={handleJoinGroup} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: palette.isDark ? '#38bdf8' : '#0369a1' }}>
                  Unirse a un grupo con código (entras como Músico)
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    placeholder="Ej. CUE-A1B2C3"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    style={{ ...palette.inputStyle, flex: 1 }}
                  />
                  <button
                    type="submit"
                    style={{
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      padding: '9px 14px',
                      borderRadius: '8px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Unirme
                  </button>
                </div>
              </form>

              {groupFeedback && (
                <div style={{ fontSize: '13px', color: palette.statusText, fontWeight: 600 }}>
                  {groupFeedback}
                </div>
              )}
            </div>

            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: palette.textPrimary, marginBottom: '10px' }}>
                Miembros en {activeGroup?.name ?? 'el grupo'}
              </div>
              {members.length === 0 ? (
                <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                  Sin miembros cargados.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {members.map((m) => {
                    const nextRole: UserRole = m.role === 'director' ? 'musico' : 'director';
                    return (
                      <div
                        key={m.user_id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '9px 12px',
                          borderRadius: '10px',
                          backgroundColor: palette.subtleSurface,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: palette.textPrimary }}>{m.name}</div>
                          <div style={{ fontSize: '11px', color: palette.textSecondary }}>
                            {m.email} · <strong>{m.role === 'director' ? 'Director' : 'Músico'}</strong>
                          </div>
                        </div>

                        {isDirector && (
                          <button
                            type="button"
                            onClick={() => handleChangeMemberRole(m.user_id, nextRole)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '7px',
                              border: `1px solid ${palette.secondaryBtnBorder}`,
                              backgroundColor: palette.secondaryBtnBg,
                              color: m.role === 'director'
                                ? (palette.isDark ? '#38bdf8' : '#0369a1')
                                : (palette.isDark ? '#fbbf24' : '#92400e'),
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            {m.role === 'director' ? 'Pasar a Músico' : 'Hacer Director'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {isDirector && showNewSongForm && (
          <form
            onSubmit={handleCreateSong}
            style={{
              ...palette.cardStyle,
              padding: '18px',
              marginBottom: '24px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '12px',
            }}
          >
            <input
              placeholder="Título de la canción *"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
              style={palette.inputStyle}
            />
            <input
              placeholder="Artista / Banda"
              value={newArtist}
              onChange={(e) => setNewArtist(e.target.value)}
              style={palette.inputStyle}
            />
            <select
              value={newOriginalKey}
              onChange={(e) => setNewOriginalKey(e.target.value)}
              style={palette.inputStyle}
            >
              {MUSICAL_KEYS.map((k) => (
                <option key={k} value={k}>Tono original: {k}</option>
              ))}
            </select>
            <input
              type="number"
              placeholder="BPM"
              value={newBpm}
              onChange={(e) => setNewBpm(e.target.value)}
              style={palette.inputStyle}
            />

            <ChordEditorToolbar
              textareaRef={chordTextareaRef}
              value={newChordPro}
              onChange={setNewChordPro}
              originalKey={newOriginalKey}
            />

            <textarea
              ref={chordTextareaRef}
              placeholder="Letra con acordes en formato ChordPro, ej: [G]Aquí estamos [Em7]hoy"
              value={newChordPro}
              onChange={(e) => setNewChordPro(e.target.value)}
              rows={4}
              required
              style={{
                ...palette.inputStyle,
                gridColumn: '1 / -1',
              }}
            />

            <div
              style={{
                gridColumn: '1 / -1',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <button
                type="submit"
                style={{
                  backgroundColor: '#4f46e5',
                  color: '#ffffff',
                  border: 'none',
                  padding: '10px 16px',
                  borderRadius: '8px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Guardar en repertorio
              </button>

              <button
                type="button"
                onClick={() => setShowSongPreview((v) => !v)}
                style={{
                  backgroundColor: palette.subtleSurface,
                  color: palette.textMuted,
                  border: `1px solid ${palette.secondaryBtnBorder}`,
                  padding: '9px 14px',
                  borderRadius: '8px',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                {showSongPreview ? 'Ocultar vista previa' : 'Ver vista previa'}
              </button>
            </div>

            {showSongPreview && (
              <div
                style={{
                  gridColumn: '1 / -1',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  backgroundColor: palette.subtleSurface,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 800, color: palette.textSecondary, marginBottom: '8px' }}>
                  VISTA PREVIA EN VIVO
                </div>
                <ChordProRenderer chordpro={newChordPro} theme={resolvedTheme} fontSizePx={19} />
              </div>
            )}
          </form>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '20px',
            alignItems: 'start',
          }}
        >
          {/* Columna 1: Setlists */}
          <aside
            style={{
              ...palette.cardStyle,
              padding: '18px',
              minWidth: 0,
            }}
          >
            <h2 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 700, color: palette.textPrimary }}>
              Setlists
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
              {setlists.length === 0 ? (
                <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                  No hay setlists creados aún en este grupo.
                </p>
              ) : (
                setlists.map((sl) => {
                  const active = sl.id === selectedSetlistId;
                  return (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => loadSetlistDetail(sl.id)}
                      style={{
                        textAlign: 'left',
                        padding: '11px 13px',
                        borderRadius: '10px',
                        border: active ? '1.5px solid #4f46e5' : `1px solid ${palette.borderColor}`,
                        backgroundColor: active ? palette.activeSetlistBg : palette.subtleSurface,
                        color: palette.textPrimary,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '14px' }}>{sl.name}</div>
                      <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '3px' }}>
                        {sl.event_date ?? 'Sin fecha'} · {sl.song_count} canciones
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {isDirector && selectedGroupId && (
              <form
                onSubmit={handleCreateSetlist}
                style={{
                  paddingTop: '14px',
                  borderTop: `1px solid ${palette.borderColor}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 700, color: palette.textMuted }}>
                  Nuevo setlist
                </div>
                <input
                  placeholder="Ej. Servicio Domingo AM"
                  value={newSetlistName}
                  onChange={(e) => setNewSetlistName(e.target.value)}
                  style={palette.inputStyle}
                />
                <input
                  type="date"
                  value={newSetlistDate}
                  onChange={(e) => setNewSetlistDate(e.target.value)}
                  style={palette.inputStyle}
                />
                <button
                  type="submit"
                  style={{
                    backgroundColor: palette.isDark ? '#4f46e5' : '#0f172a',
                    color: '#ffffff',
                    border: 'none',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '13px',
                  }}
                >
                  + Crear setlist
                </button>
              </form>
            )}
          </aside>

          {/* Columna 2: Visor principal ChordPro */}
          <section
            style={{
              ...palette.cardStyle,
              padding: '22px',
              minWidth: 0,
            }}
          >
            {activeItem ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    paddingBottom: '16px',
                    marginBottom: '18px',
                    borderBottom: `1px solid ${palette.borderColor}`,
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 800, color: palette.textPrimary }}>
                      {activeItem.position}. {activeItem.title}
                    </h2>
                    <div style={{ color: palette.textSecondary, fontSize: '13px', marginTop: '4px' }}>
                      {activeItem.artist ?? 'Artista no especificado'} · Original:{' '}
                      <strong className="mono" style={{ color: palette.textPrimary }}>{activeItem.original_key}</strong>
                      {activeItem.effective_bpm ? ` · ${activeItem.effective_bpm} BPM` : ''}
                      {` · ${activeItem.time_signature}`}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {isDirector &&
                      selectedGroupId &&
                      activeSongRecord &&
                      !activeSongRecord.source_global_song_id && (
                        <SubmitToLibraryModal
                          groupId={selectedGroupId}
                          song={activeSongRecord}
                          theme={resolvedTheme}
                          onSubmitted={async () => {
                            setStatusMessage('Canción enviada a revisión para la Biblioteca Global');
                          }}
                        />
                      )}

                    <span style={{ fontSize: '12px', color: palette.textSecondary, fontWeight: 600 }}>
                      Tono en vivo:
                    </span>
                    <select
                      value={displayedKey}
                      onChange={(e) => setLiveKeyOverride(e.target.value)}
                      className="mono"
                      style={{
                        padding: '8px 12px',
                        borderRadius: '8px',
                        backgroundColor: palette.keyBadgeBg,
                        color: palette.keyBadgeText,
                        border: `1px solid ${palette.keyBadgeBorder}`,
                        fontWeight: 800,
                      }}
                    >
                      {MUSICAL_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeItem.director_cues && (
                  <div
                    style={{
                      backgroundColor: palette.cueBg,
                      border: `1px solid ${palette.cueBorder}`,
                      color: palette.cueText,
                      padding: '12px 16px',
                      borderRadius: '10px',
                      marginBottom: '20px',
                      fontSize: '14px',
                      fontWeight: 700,
                    }}
                  >
                    Cue del director: {activeItem.director_cues}
                  </div>
                )}

                <ChordProRenderer
                  chordpro={displayedChordPro}
                  theme={resolvedTheme}
                  fontSizePx={settings.studyFontSize}
                />
              </>
            ) : (
              <div style={{ padding: '36px 12px', textAlign: 'center', color: palette.textSecondary }}>
                Selecciona un setlist y agrega canciones para ver su partitura en ChordPro.
              </div>
            )}
          </section>

          {/* Columna 3: Orden del setlist y agregar canción */}
          <aside
            style={{
              ...palette.cardStyle,
              padding: '18px',
              minWidth: 0,
            }}
          >
            <h2 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 700, color: palette.textPrimary }}>
              Orden del setlist
            </h2>

            {items.length === 0 ? (
              <p style={{ color: palette.textSecondary, fontSize: '13px', margin: '0 0 14px' }}>
                Aún no hay canciones en este setlist.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {items.map((item, idx) => {
                  const isCurrent = idx === selectedIndex;
                  return (
                    <button
                      key={item.item_id}
                      type="button"
                      onClick={() => {
                        setLiveKeyOverride(null);
                        setSelectedIndex(idx);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: isCurrent ? '1.5px solid #d97706' : `1px solid ${palette.borderColor}`,
                        backgroundColor: isCurrent ? palette.activeItemBg : palette.subtleSurface,
                        color: palette.textPrimary,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <strong style={{ fontSize: '13px' }}>
                          {item.position}. {item.title}
                        </strong>
                        <span className="mono" style={{ color: palette.keyBadgeText, fontWeight: 800 }}>
                          {item.effective_key}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '3px' }}>
                        {item.effective_bpm ? `${item.effective_bpm} BPM` : 'BPM libre'}
                        {item.director_cues ? ` · ${item.director_cues}` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {isDirector && selectedSetlistId && (
              <form
                onSubmit={handleAddSongToSetlist}
                style={{
                  marginTop: '16px',
                  paddingTop: '14px',
                  borderTop: `1px solid ${palette.borderColor}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 700, color: palette.textMuted }}>
                  Agregar canción al setlist
                </div>
                {songs.length === 0 ? (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      backgroundColor: palette.subtleSurface,
                      border: `1px dashed ${palette.secondaryBtnBorder}`,
                      fontSize: '12px',
                      color: palette.textSecondary,
                    }}
                  >
                    Este grupo aún no tiene canciones en su repertorio. Copia una desde{' '}
                    <strong>Biblioteca</strong> o crea una con <strong>+ Nueva canción</strong>.
                  </div>
                ) : (
                  <select
                    value={songToAddId}
                    onChange={(e) => setSongToAddId(e.target.value)}
                    style={palette.inputStyle}
                  >
                    {songs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} (Orig: {s.original_key})
                      </option>
                    ))}
                  </select>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '8px' }}>
                  <input
                    placeholder="Tono (ej. A)"
                    value={targetKeyInput}
                    onChange={(e) => setTargetKeyInput(e.target.value)}
                    style={palette.inputStyle}
                  />
                  <input
                    type="number"
                    placeholder="BPM"
                    value={bpmOverrideInput}
                    onChange={(e) => setBpmOverrideInput(e.target.value)}
                    style={palette.inputStyle}
                  />
                </div>
                <input
                  placeholder="Cue / señal del director"
                  value={cuesInput}
                  onChange={(e) => setCuesInput(e.target.value)}
                  style={palette.inputStyle}
                />
                <button
                  type="submit"
                  disabled={songs.length === 0}
                  style={{
                    backgroundColor: '#4f46e5',
                    color: '#ffffff',
                    border: 'none',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: songs.length === 0 ? 'not-allowed' : 'pointer',
                    opacity: songs.length === 0 ? 0.55 : 1,
                  }}
                >
                  Añadir al setlist
                </button>
              </form>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}