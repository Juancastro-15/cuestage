'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AdminUsersModal } from '@/components/AdminUsersModal';
import {
  BlockAvailabilityModal,
  type AvailabilityBlock,
} from '@/components/BlockAvailabilityModal';
import { ChordEditorToolbar } from '@/components/ChordEditorToolbar';
import { ChordProRenderer } from '@/components/ChordProRenderer';
import { CueStageBrandMark } from '@/components/CueStageBrandMark';
import {
  EventBuilderView,
  type EventDraftPayload,
  type EventParticipantSlot,
} from '@/components/EventBuilderView';
import { InviteMemberModal } from '@/components/InviteMemberModal';
import { useAutoSync } from '@/hooks/useAutoSync';
import { LibraryModal } from '@/components/LibraryModal';
import { LibraryReviewQueue } from '@/components/LibraryReviewQueue';
import {
  MemberProfileCard,
  type MemberProfileDetails,
} from '@/components/MemberProfileCard';
import { NewSongSplitButton } from '@/components/NewSongSplitButton';
import { RolesPermissionsModal } from '@/components/RolesPermissionsModal';
import { ScheduleCalendar } from '@/components/ScheduleCalendar';
import { SettingsModal } from '@/components/SettingsModal';
import { SongSectionEditor } from '@/components/SongSectionEditor';
import { SubmitToLibraryModal } from '@/components/SubmitToLibraryModal';
import { TunerDrawer } from '@/components/TunerDrawer';
import { type ResolvedTheme, useCueStageSettings } from '@/hooks/useCueStageSettings';
import {
  exportSetlistToPdf,
  songToExportItem,
  type PdfContentMode,
  type PdfExportMode,
} from '@/lib/export-setlist-pdf';
import {
  hasGroupPermission,
  normalizeGroupRole,
  ROLE_LABELS,
  type GroupRole,
} from '@/lib/group-permissions';
import {
  migrateLegacyChordProToSections,
  sectionsToLegacyChordPro,
} from '@/lib/song-structure-migration';
import { transposeChordPro } from '@/lib/transpose';
import type {
  CueStageSong,
  SetlistStructureRef,
  SongSectionBlock,
} from '@/types/song-structure';

const MUSICAL_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

const ENHARMONIC_TO_KEY: Record<string, string> = {
  'C#': 'C#',
  Db: 'C#',
  'D#': 'Eb',
  Eb: 'Eb',
  'F#': 'F#',
  Gb: 'F#',
  'G#': 'Ab',
  Ab: 'Ab',
  'A#': 'Bb',
  Bb: 'Bb',
};

function normalizeKeyForStep(key: string): string {
  const root = key.replace(/m(aj)?7?.*$/i, '').trim();
  return ENHARMONIC_TO_KEY[root] ?? (MUSICAL_KEYS.includes(root) ? root : 'C');
}

function stepMusicalKey(currentKey: string, delta: -1 | 1): string {
  const normalized = normalizeKeyForStep(currentKey);
  const idx = MUSICAL_KEYS.indexOf(normalized);
  const safeIdx = idx === -1 ? 0 : idx;
  return MUSICAL_KEYS[(safeIdx + delta + MUSICAL_KEYS.length) % MUSICAL_KEYS.length];
}

function toLocalDateIso(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatEventDateLabel(eventDate: string | null): string {
  if (!eventDate) return 'Sin fecha';
  const isoMatch = eventDate.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!isoMatch) return eventDate.slice(0, 10);
  const dt = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

type UserRole = GroupRole | 'director' | 'musico';
type AuthMode = 'login' | 'register';
type NavSection = 'inicio' | 'calendario' | 'eventos' | 'canciones' | 'grupos';
type EventStatus = 'programado' | 'en_vivo' | 'finalizado';
type NotificationKind = 'invite' | 'event' | 'role' | 'info';

interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  groupId?: string;
  targetNav?: NavSection;
}

interface EventMeta {
  time: string;
  location: string;
  status: EventStatus;
  reminders: string[];
  rehearsals: string[];
  isDraft?: boolean;
  coverUrl?: string | null;
  slots?: EventParticipantSlot[];
  _updatedAt?: number;
}

interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  username?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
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
  username?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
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
  sections_json?: SongSectionBlock[] | null;
  arrangement_json?: SetlistStructureRef[] | null;
}

interface SongRecord {
  id: string;
  title: string;
  artist: string | null;
  original_key: string;
  bpm: number | null;
  time_signature: string;
  content_chordpro: string;
  sections_json?: SongSectionBlock[] | null;
  arrangement_json?: SetlistStructureRef[] | null;
  general_notes: string | null;
  source_global_song_id?: string | null;
  library_status?: 'none' | 'pending' | 'approved' | 'rejected' | null;
  has_library_submission?: boolean;
  is_favorite?: boolean;
}

function toCueStageSong(record: {
  id: string;
  title: string;
  artist?: string | null;
  original_key?: string | null;
  bpm?: number | null;
  time_signature?: string | null;
  content_chordpro?: string | null;
  sections_json?: SongSectionBlock[] | null;
  arrangement_json?: SetlistStructureRef[] | null;
}): CueStageSong {
  const legacyText = record.content_chordpro ?? '';
  const sections =
    Array.isArray(record.sections_json) && record.sections_json.length > 0
      ? record.sections_json
      : migrateLegacyChordProToSections(legacyText);

  return {
    id: String(record.id),
    title: record.title,
    artist: record.artist ?? undefined,
    key: record.original_key ?? undefined,
    tempo: record.bpm ?? undefined,
    timeSignature: record.time_signature ?? undefined,
    sections,
    arrangement: record.arrangement_json ?? undefined,
    legacyChordPro: legacyText || sectionsToLegacyChordPro(sections),
  };
}

const DEFAULT_CHORDPRO = '[G]Aquí estamos [Em7]hoy\n[C]Rindiendo todo [D]el ser';

const EVENT_META_STORAGE_KEY = 'cuestage:event_meta:v1';
const FAVORITE_SONGS_KEY = 'cuestage:favorite_songs:v1';
const NOTIFICATIONS_STORAGE_KEY = 'cuestage:notifications:v1';
const SEEN_GROUPS_STORAGE_KEY = 'cuestage:seen_groups:v1';
const SUBMITTED_SONGS_SESSION_KEY = 'cuestage:submitted_library_songs:v1';

const DEFAULT_EVENT_META: EventMeta = {
  time: '08:00',
  location: 'Iglesia',
  status: 'programado',
  reminders: [],
  rehearsals: [],
  isDraft: false,
  coverUrl: null,
  slots: [],
};

const DEFAULT_PARTICIPANT_ROLES = ['Vocalistas', 'Banda'] as const;

function getThemePalette(theme: ResolvedTheme) {
  const isDark = theme === 'dark';

  return {
    isDark,
    pageBg: isDark ? '#090d16' : '#f4f6fa',
    railBg: isDark ? '#0d1322' : '#ffffff',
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
    heroBannerBg: isDark ? '#132136' : '#e0f2fe',
    heroBannerBorder: isDark ? '#1e3a5f' : '#bae6fd',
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
    dangerBg: isDark ? '#450a0a' : '#fef2f2',
    dangerBorder: isDark ? '#7f1d1d' : '#fecaca',
    dangerText: isDark ? '#fca5a5' : '#b91c1c',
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
    primaryCtaBg: '#2563eb',
    linkColor: isDark ? '#818cf8' : '#4f46e5',
  };
}

export default function CueStageHomePage() {
  const { settings, resolvedTheme, updateSetting, resetSettings } = useCueStageSettings();
  const palette = useMemo(() => getThemePalette(resolvedTheme), [resolvedTheme]);

  const [activeNav, setActiveNav] = useState<NavSection>('inicio');
  const [songsSubTab, setSongsSubTab] = useState<'repertorio' | 'pending'>('repertorio');
  const [eventSubView, setEventSubView] = useState<'overview' | 'setlist'>('overview');
  const [eventBuilderOpen, setEventBuilderOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  // Modal de exportación PDF
  const [pdfModalOpen, setPdfModalOpen] = useState<boolean>(false);
  const [pdfExportMode, setPdfExportMode] = useState<PdfExportMode>('setlist');
  const [pdfContentMode, setPdfContentMode] = useState<PdfContentMode>('lyrics_and_chords');

  // Modal secundario: Ver / Pegar ChordPro (texto plano)
  const [rawChordProModalOpen, setRawChordProModalOpen] = useState<boolean>(false);

  // Notificaciones
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [inviteTestGroupName, setInviteTestGroupName] = useState<string>('');

  const [user, setUser] = useState<SessionUser | null>(null);
  const [isReviewer, setIsReviewer] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [registerName, setRegisterName] = useState<string>('');
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginError, setLoginError] = useState<string>('');
  const [loggingIn, setLoggingIn] = useState<boolean>(false);

  // Grupos, miembros, invitaciones, permisos y bloqueos en Neon
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [members, setMembers] = useState<GroupMemberItem[]>([]);
  const [memberSearch, setMemberSearch] = useState<string>('');
  const [inviteModalOpen, setInviteModalOpen] = useState<boolean>(false);
  const [rolesModalOpen, setRolesModalOpen] = useState<boolean>(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [availabilityBlocks, setAvailabilityBlocks] = useState<AvailabilityBlock[]>([]);
  const [blockModalOpen, setBlockModalOpen] = useState<boolean>(false);
  const [blockDefaultDate, setBlockDefaultDate] = useState<string>(() => toLocalDateIso());
  const [newGroupName, setNewGroupName] = useState<string>('');
  const [renameGroupName, setRenameGroupName] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [groupFeedback, setGroupFeedback] = useState<string>('');

  // Eventos (respaldados en /api/setlists) y repertorio
  const [setlists, setSetlists] = useState<SetlistSummary[]>([]);
  const [selectedSetlistId, setSelectedSetlistId] = useState<string>('');
  const [items, setItems] = useState<SetlistItemView[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [songs, setSongs] = useState<SongRecord[]>([]);
  const [libraryRefreshKey, setLibraryRefreshKey] = useState<number>(0);

  // Refs para evitar stale state al recargar o cambiar de grupo
  const selectedGroupIdRef = useRef<string>('');
  const selectedSetlistIdRef = useRef<string>('');

  // Biblioteca del grupo
  const [songSearch, setSongSearch] = useState<string>('');
  const [songKeyFilter, setSongKeyFilter] = useState<string>('ALL');
  const [songSort, setSongSort] = useState<'title_asc' | 'bpm_asc' | 'bpm_desc'>('title_asc');
  const [songViewMode, setSongViewMode] = useState<'table' | 'cards'>('table');
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [favoriteSongIds, setFavoriteSongIds] = useState<string[]>([]);
  const [openSongMenuId, setOpenSongMenuId] = useState<string | null>(null);
  const [songToSubmitToLibrary, setSongToSubmitToLibrary] = useState<SongRecord | null>(null);
  const [submittedSongIds, setSubmittedSongIds] = useState<string[]>([]);

  // Edición de evento activo
  const [editingEvent, setEditingEvent] = useState<boolean>(false);
  const [editEventName, setEditEventName] = useState<string>('');
  const [editEventDate, setEditEventDate] = useState<string>('');
  const [editEventTime, setEditEventTime] = useState<string>('08:00');
  const [editEventLocation, setEditEventLocation] = useState<string>('Iglesia');

  // Asignación rápida de participantes por rol en el evento
  const [assigningSlotId, setAssigningSlotId] = useState<string | null>(null);
  const [showAddSongQuickBar, setShowAddSongQuickBar] = useState<boolean>(false);

  // Edición de ítem del setlist
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemKey, setEditItemKey] = useState<string>('');
  const [editItemBpm, setEditItemBpm] = useState<string>('');
  const [editItemCues, setEditItemCues] = useState<string>('');

  // Metadata por evento (caché local + sincronizada con /api/setlists/[id]/meta)
  const [eventMetaMap, setEventMetaMap] = useState<Record<string, EventMeta>>({});
  const [newReminderText, setNewReminderText] = useState('');
  const [newRehearsalText, setNewRehearsalText] = useState('');

  const [stageMode, setStageMode] = useState<boolean>(false);
  const [stageForceDark, setStageForceDark] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(settings.stageFontSize);
  const [liveKeyOverride, setLiveKeyOverride] = useState<string | null>(null);
  const [followDirector, setFollowDirector] = useState<boolean>(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Formulario rápido nuevo evento
  const [newSetlistName, setNewSetlistName] = useState('');
  const [newSetlistDate, setNewSetlistDate] = useState('');
  const [newEventTime, setNewEventTime] = useState('08:00');
  const [newEventLocation, setNewEventLocation] = useState('Iglesia');

  // Formulario agregar canción al setlist del evento
  const [songToAddId, setSongToAddId] = useState('');
  const [targetKeyInput, setTargetKeyInput] = useState('');
  const [bpmOverrideInput, setBpmOverrideInput] = useState('');
  const [cuesInput, setCuesInput] = useState('');

  // Formulario crear / editar canción (por secciones por defecto + modal ChordPro)
  const [editingSongId, setEditingSongId] = useState<string | null>(null);
  const [editingSongRecord, setEditingSongRecord] = useState<SongRecord | null>(null);
  const [syncToGlobalLibrary, setSyncToGlobalLibrary] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newOriginalKey, setNewOriginalKey] = useState('G');
  const [newBpm, setNewBpm] = useState('72');
  const [newChordPro, setNewChordPro] = useState(DEFAULT_CHORDPRO);
  const [draftSections, setDraftSections] = useState<SongSectionBlock[]>(() =>
    migrateLegacyChordProToSections(DEFAULT_CHORDPRO)
  );
  const [editorSyncToken, setEditorSyncToken] = useState<number>(0);
  const [showNewSongForm, setShowNewSongForm] = useState(false);
  const [showSongPreview, setShowSongPreview] = useState(settings.showSongPreviewByDefault);
  const chordTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const addSongSelectRef = useRef<HTMLSelectElement | null>(null);
  const syncRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    selectedGroupIdRef.current = selectedGroupId;
  }, [selectedGroupId]);

  useEffect(() => {
    selectedSetlistIdRef.current = selectedSetlistId;
  }, [selectedSetlistId]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(EVENT_META_STORAGE_KEY);
      if (raw) {
        setEventMetaMap(JSON.parse(raw) as Record<string, EventMeta>);
      }
    } catch {
      // Ignorar errores de lectura
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(EVENT_META_STORAGE_KEY, JSON.stringify(eventMetaMap));
    } catch {
      // Ignorar errores de escritura
    }
  }, [eventMetaMap]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FAVORITE_SONGS_KEY);
      if (raw) {
        setFavoriteSongIds(JSON.parse(raw) as string[]);
      }
    } catch {
      // Ignorar errores de lectura
    }
  }, []);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SUBMITTED_SONGS_SESSION_KEY);
      if (raw) {
        setSubmittedSongIds(JSON.parse(raw) as string[]);
      }
    } catch {
      // Ignorar errores de lectura
    }
  }, []);

  useEffect(() => {
    if (!openSongMenuId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSongMenuId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openSongMenuId]);

  useEffect(() => {
    if (!rawChordProModalOpen && !pdfModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRawChordProModalOpen(false);
        setPdfModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rawChordProModalOpen, pdfModalOpen]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
      if (raw) {
        setNotifications(JSON.parse(raw) as AppNotification[]);
      }
    } catch {
      // Ignorar errores de lectura
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifications));
    } catch {
      // Ignorar errores de escritura
    }
  }, [notifications]);

  useEffect(() => {
    if (!user || groups.length === 0) return;
    try {
      const rawSeen = window.localStorage.getItem(SEEN_GROUPS_STORAGE_KEY);
      const seenIds: string[] = rawSeen ? (JSON.parse(rawSeen) as string[]) : [];
      if (seenIds.length === 0) {
        window.localStorage.setItem(
          SEEN_GROUPS_STORAGE_KEY,
          JSON.stringify(groups.map((g) => g.id))
        );
        return;
      }
      const newlyJoined = groups.filter((g) => !seenIds.includes(g.id));
      if (newlyJoined.length > 0) {
        setNotifications((prev) => {
          const existingIds = new Set(prev.map((n) => n.id));
          const added: AppNotification[] = newlyJoined
            .filter((g) => !existingIds.has(`grp-${g.id}`))
            .map((g) => ({
              id: `grp-${g.id}`,
              kind: 'invite',
              title: `Fuiste invitado a ${g.name}`,
              body: `Ahora formas parte del grupo como ${ROLE_LABELS[normalizeGroupRole(g.my_role)]}.`,
              createdAt: new Date().toISOString(),
              read: false,
              groupId: g.id,
              targetNav: 'grupos',
            }));
          return added.length ? [...added, ...prev] : prev;
        });
        window.localStorage.setItem(
          SEEN_GROUPS_STORAGE_KEY,
          JSON.stringify(Array.from(new Set([...seenIds, ...groups.map((g) => g.id)])))
        );
      }
    } catch {
      // Ignorar errores de storage
    }
  }, [user, groups]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  function markNotificationRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  function markAllNotificationsRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  function pushMockInviteNotification(groupName: string) {
    const clean = groupName.trim() || 'Coro Principal';
    const item: AppNotification = {
      id: `inv-${Date.now()}`,
      kind: 'invite',
      title: `Fuiste invitado a ${clean}`,
      body: 'Te enviaron una invitación para unirte al equipo. Revisa el código en Grupos.',
      createdAt: new Date().toISOString(),
      read: false,
      targetNav: 'grupos',
    };
    setNotifications((prev) => [item, ...prev]);
    setInviteTestGroupName('');
  }

  const weekStripDays = useMemo(() => {
    const base = new Date();
    const formatterDay = new Intl.DateTimeFormat('es-CO', { weekday: 'short' });
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const iso = toLocalDateIso(d);
      const hasEvent = setlists.some((sl) => sl.event_date?.slice(0, 10) === iso);
      return {
        iso,
        label: formatterDay.format(d).replace('.', '').slice(0, 3),
        dayNum: d.getDate(),
        isToday: i === 0,
        hasEvent,
      };
    });
  }, [setlists]);

  async function toggleFavoriteSong(songId: string) {
    const previous = favoriteSongIds;
    const next = previous.includes(songId)
      ? previous.filter((id) => id !== songId)
      : [...previous, songId];

    setFavoriteSongIds(next);
    try {
      window.localStorage.setItem(FAVORITE_SONGS_KEY, JSON.stringify(next));
    } catch {
      // Ignorar errores de escritura
    }

    try {
      const res = await fetch(`/api/songs/${encodeURIComponent(songId)}/favorite`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('No se pudo actualizar favorito');

      const data = await res.json();
      const serverFav = Boolean(data.isFavorite);

      setFavoriteSongIds((curr) => {
        const synced = serverFav
          ? Array.from(new Set([...curr, songId]))
          : curr.filter((id) => id !== songId);
        try {
          window.localStorage.setItem(FAVORITE_SONGS_KEY, JSON.stringify(synced));
        } catch {
          // Ignorar errores de escritura
        }
        return synced;
      });
    } catch {
      setFavoriteSongIds(previous);
      try {
        window.localStorage.setItem(FAVORITE_SONGS_KEY, JSON.stringify(previous));
      } catch {
        // Ignorar errores de escritura
      }
      setStatusMessage('No se pudo sincronizar el favorito con el servidor');
    }
  }

  useEffect(() => {
    setShowSongPreview(settings.showSongPreviewByDefault);
  }, [settings.showSongPreviewByDefault]);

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
        // Ignorar si el navegador no permite Wake Lock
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

  useEffect(() => {
    setRenameGroupName(activeGroup?.name ?? '');
  }, [activeGroup?.id, activeGroup?.name]);

  const activeEvent = useMemo(
    () => setlists.find((sl) => sl.id === selectedSetlistId) ?? null,
    [setlists, selectedSetlistId]
  );

  const activeEventMeta: EventMeta = activeEvent
    ? { ...DEFAULT_EVENT_META, ...(eventMetaMap[activeEvent.id] ?? {}) }
    : DEFAULT_EVENT_META;

  const participantSlots = useMemo<EventParticipantSlot[]>(() => {
    const current = activeEventMeta.slots ?? [];
    if (current.length > 0) return current;
    return DEFAULT_PARTICIPANT_ROLES.map((section, idx) => ({
      id: `slot-${section.toLowerCase()}-${idx}`,
      label: section,
      section,
      userId: null,
    }));
  }, [activeEventMeta.slots]);

  type PersistEventMetaResult =
    | { ok: true; status: number }
    | { ok: false; status?: number; error: string; networkError?: boolean };

  async function persistEventMeta(
    setlistId: string,
    meta: EventMeta
  ): Promise<PersistEventMetaResult> {
    if (!setlistId) {
      return { ok: false, error: 'Falta el identificador del evento' };
    }

    try {
      const res = await fetch(`/api/setlists/${encodeURIComponent(setlistId)}/meta`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          time: meta.time,
          location: meta.location,
          status: meta.status,
          reminders: meta.reminders,
          rehearsals: meta.rehearsals,
          slots: meta.slots ?? [],
          coverUrl: meta.coverUrl ?? null,
          isDraft: Boolean(meta.isDraft),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const error =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : `Error HTTP ${res.status}`;
        console.warn('No se pudo persistir metadata del evento:', res.status, error);
        return { ok: false, status: res.status, error };
      }

      return { ok: true, status: res.status };
    } catch {
      return { ok: false, error: 'Sin conexión; se mantiene caché local', networkError: true };
    }
  }

  async function fetchEventMeta(setlistId: string): Promise<EventMeta | null> {
    if (!setlistId) return null;
    try {
      const res = await fetch(`/api/setlists/${encodeURIComponent(setlistId)}/meta`, {
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.meta) return null;
      const rawSlots = Array.isArray(data.meta.slots) ? data.meta.slots : [];
      const normalizedSlots: EventParticipantSlot[] = rawSlots.map(
  (s: EventParticipantSlot & { user_id?: string | null }, i: number) => ({
    id: s.id ?? `slot-${i}`,
    label: s.label ?? s.section ?? 'Participante',
    section: s.section ?? 'Participante',
    userId: s.userId ?? s.user_id ?? null,
    userIds: Array.isArray(s.userIds) ? s.userIds : undefined,
  })
);
      return {
        ...DEFAULT_EVENT_META,
        time: data.meta.time ?? '08:00',
        location: data.meta.location ?? 'Iglesia',
        status: (data.meta.status as EventStatus) ?? 'programado',
        reminders: Array.isArray(data.meta.reminders) ? data.meta.reminders : [],
        rehearsals: Array.isArray(data.meta.rehearsals) ? data.meta.rehearsals : [],
        slots: normalizedSlots,
        coverUrl: data.meta.coverUrl ?? null,
        isDraft: Boolean(data.meta.isDraft),
        _updatedAt: Date.now(),
      };
    } catch {
      return null;
    }
  }

  function updateActiveEventMeta(patch: Partial<EventMeta>) {
    if (!activeEvent) return;
    const nextMeta: EventMeta = {
      ...DEFAULT_EVENT_META,
      ...(eventMetaMap[activeEvent.id] ?? {}),
      ...patch,
      _updatedAt: Date.now(),
    };
    setEventMetaMap((prev) => ({
      ...prev,
      [activeEvent.id]: nextMeta,
    }));
    void persistEventMeta(activeEvent.id, nextMeta);
  }

function handleAssignParticipantSlot(slotId: string, userId: string | null) {
    if (!activeEvent) return;
    const baseSlots =
      activeEventMeta.slots && activeEventMeta.slots.length > 0
        ? activeEventMeta.slots
        : participantSlots;
    const nextSlots = baseSlots.map((slot) =>
      slot.id === slotId
        ? { ...slot, userId: userId || null, userIds: userId ? [userId] : undefined }
        : slot
    );
    updateActiveEventMeta({ slots: nextSlots });
    setAssigningSlotId(null);
    setStatusMessage('Participante actualizado en el evento');
  }

  function handleAssignAllToSlot(slotId: string) {
    if (!activeEvent || !canManageEvents) return;
    const allIds = members.map((m) => m.user_id);
    if (allIds.length === 0) return;

    const baseSlots =
      activeEventMeta.slots && activeEventMeta.slots.length > 0
        ? activeEventMeta.slots
        : participantSlots;

    const nextSlots = baseSlots.map((slot) =>
      slot.id === slotId
        ? { ...slot, userId: allIds[0] ?? null, userIds: allIds }
        : slot
    );

    updateActiveEventMeta({ slots: nextSlots });
    setAssigningSlotId(null);
    setStatusMessage(`Todos los miembros (${allIds.length}) asignados al rol`);
  }

  const effectiveRole: GroupRole = normalizeGroupRole(activeGroup?.my_role ?? user?.role ?? 'miembro');
  const canInviteMembers = hasGroupPermission(effectiveRole, 'invite_members');
  const canAssignAdmin = hasGroupPermission(effectiveRole, 'assign_admin');
  const canRemoveMembers = hasGroupPermission(effectiveRole, 'remove_members');
  const canManageGroup = canInviteMembers || canAssignAdmin || canRemoveMembers;
  const canManageEvents = hasGroupPermission(effectiveRole, 'edit_repertoire');
  const canManageSongs = hasGroupPermission(effectiveRole, 'add_edit_song');
  const canSyncGlobal =
    (user?.role as string | undefined) === 'director' ||
    effectiveRole === 'propietario' ||
    effectiveRole === 'administrador';

  const normalizeSongSignature = (
    s: Pick<SongRecord, 'title' | 'artist' | 'original_key'>
  ) =>
    `${s.title.trim().toLowerCase()}::${(s.artist ?? '').trim().toLowerCase()}::${s.original_key.trim().toLowerCase()}`;

  const submittedSignatures = useMemo(() => {
    const set = new Set<string>();
    for (const id of submittedSongIds) {
      const found = songs.find((s) => s.id === id);
      if (found) set.add(normalizeSongSignature(found));
    }
    return set;
  }, [submittedSongIds, songs]);

  function markSongAsSubmittedToLibrary(songId: string) {
    setSubmittedSongIds((prev) => {
      if (prev.includes(songId)) return prev;
      const next = [...prev, songId];
      try {
        window.sessionStorage.setItem(SUBMITTED_SONGS_SESSION_KEY, JSON.stringify(next));
      } catch {
        // Ignorar errores de escritura
      }
      return next;
    });
  }

  async function handleLibrarySubmitted(
    songId: string,
    result?: { publishedImmediately?: boolean }
  ) {
    markSongAsSubmittedToLibrary(songId);
    if (result?.publishedImmediately) {
      setLibraryRefreshKey((k) => k + 1);
    }
    setStatusMessage(
      result?.publishedImmediately
        ? 'Canción publicada de inmediato en la Biblioteca Global'
        : 'Canción enviada a revisión para la Biblioteca Global'
    );
    if (selectedGroupId) {
      await loadGroupContent(
        selectedGroupId,
        selectedSetlistId || undefined,
        selectedSetlistId || undefined
      );
    }
  }

  function canSubmitSongToLibrary(s: SongRecord): boolean {
    if (!hasGroupPermission(effectiveRole, 'share_song_library')) return false;
    if (s.source_global_song_id) return false;
    if (s.has_library_submission) return false;
    if (s.library_status === 'pending' || s.library_status === 'approved') return false;
    if (submittedSongIds.includes(s.id)) return false;
    if (submittedSignatures.has(normalizeSongSignature(s))) return false;
    return true;
  }

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const roleLabel = ROLE_LABELS[normalizeGroupRole(m.role)].toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.username ?? '').toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [members, memberSearch]);

  const isAnyEditorOpen =
    eventBuilderOpen ||
    editingEvent ||
    Boolean(editingItemId) ||
    showNewSongForm ||
    rawChordProModalOpen ||
    settingsOpen ||
    pdfModalOpen ||
    blockModalOpen ||
    inviteModalOpen ||
    rolesModalOpen ||
    notificationsOpen ||
    Boolean(songToSubmitToLibrary);

  useAutoSync({
    enabled: Boolean(user && selectedGroupId && !stageMode && !isAnyEditorOpen),
    intervalMs: 8000,
    onSync: () => syncRef.current(),
  });

  async function publishLiveStageState(nextIndex: number, nextKeyOverride: string | null) {
    if (!canManageEvents || !selectedSetlistId) return;
    try {
      await fetch(`/api/setlists/${encodeURIComponent(selectedSetlistId)}/live-state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activeIndex: nextIndex,
          liveKeyOverride: nextKeyOverride,
          updatedBy: user?.id,
        }),
      });
    } catch {
      // Evitar romper Stage Mode si la red falla
    }
  }

  useEffect(() => {
    if (!stageMode || !selectedSetlistId || !followDirector || canManageEvents) return;

    let cancelled = false;

    const pullLiveState = async () => {
      try {
        const res = await fetch(
          `/api/setlists/${encodeURIComponent(selectedSetlistId)}/live-state`,
          { cache: 'no-store' }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const state = data?.state as
          | { activeIndex?: number; liveKeyOverride?: string | null; updatedAt?: number }
          | undefined;
        if (!state || !state.updatedAt || state.updatedAt <= lastSyncedAt) return;

        setLastSyncedAt(state.updatedAt);
        if (typeof state.activeIndex === 'number' && items.length > 0) {
          const clamped = Math.max(0, Math.min(items.length - 1, state.activeIndex));
          setSelectedIndex(clamped);
        }
        setLiveKeyOverride(state.liveKeyOverride ?? null);
      } catch {
        // Ignorar errores transitorios de polling
      }
    };

    void pullLiveState();
    const timer = window.setInterval(pullLiveState, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [stageMode, selectedSetlistId, followDirector, canManageEvents, lastSyncedAt, items.length]);

  const usedSongIdsInActiveEvent = useMemo(
    () => new Set(items.map((it) => it.song_id)),
    [items]
  );

  const filteredSongs = useMemo(() => {
    const q = songSearch.trim().toLowerCase();
    const list = songs.filter((s) => {
      if (onlyFavorites && !favoriteSongIds.includes(s.id)) return false;
      if (songKeyFilter !== 'ALL' && s.original_key !== songKeyFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.artist ?? '').toLowerCase().includes(q) ||
        s.content_chordpro.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (songSort === 'bpm_asc') return (a.bpm ?? 999) - (b.bpm ?? 999);
      if (songSort === 'bpm_desc') return (b.bpm ?? -1) - (a.bpm ?? -1);
      return a.title.localeCompare(b.title, 'es');
    });
  }, [songs, songSearch, songKeyFilter, songSort, onlyFavorites, favoriteSongIds]);

  const editingCueStageSong: CueStageSong | null = useMemo(() => {
    if (!showNewSongForm) return null;
    if (editingSongRecord) {
      return toCueStageSong({
        ...editingSongRecord,
        title: newTitle || editingSongRecord.title,
        artist: newArtist || null,
        original_key: newOriginalKey,
        bpm: newBpm ? Number(newBpm) : null,
        content_chordpro: newChordPro,
        sections_json: draftSections,
      });
    }
    return {
      id: 'draft-new-song',
      title: newTitle,
      artist: newArtist || undefined,
      key: newOriginalKey,
      tempo: newBpm ? Number(newBpm) : undefined,
      sections: draftSections,
      legacyChordPro: newChordPro,
    };
  }, [
    showNewSongForm,
    editingSongRecord,
    newTitle,
    newArtist,
    newOriginalKey,
    newBpm,
    newChordPro,
    draftSections,
  ]);

  function handleExportActiveEventPdf(
    mode: PdfExportMode = pdfExportMode,
    contentMode: PdfContentMode = pdfContentMode
  ) {
    if (!activeEvent) return;
    exportSetlistToPdf({
      eventTitle: activeEvent.name,
      eventDate: `${formatEventDateLabel(activeEvent.event_date)} · ${activeEventMeta.time}`,
      groupName: activeGroup?.name,
      mode,
      contentMode,
      items: items.map((item) => {
        const songObj = toCueStageSong({
          id: item.song_id,
          title: item.title,
          artist: item.artist,
          original_key: item.effective_key,
          bpm: item.effective_bpm,
          time_signature: item.time_signature,
          content_chordpro: item.content_chordpro,
          sections_json: item.sections_json,
          arrangement_json: item.arrangement_json,
        });
        return songToExportItem(songObj, activeEventMeta.time, {
          directorCues: item.director_cues,
        });
      }),
    });
  }

  async function loadGroupMembers(groupId: string) {
    if (!groupId) {
      setMembers([]);
      setSelectedMemberId('');
      return;
    }
    const res = await fetch(`/api/groups/${groupId}/members`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const loadedMembers: GroupMemberItem[] = data.members ?? [];
      setMembers(loadedMembers);
      setSelectedMemberId((prev) =>
        prev && loadedMembers.some((m) => m.user_id === prev)
          ? prev
          : user?.id && loadedMembers.some((m) => m.user_id === user.id)
            ? user.id
            : loadedMembers[0]?.user_id ?? ''
      );
    }
  }

  async function loadAvailabilityBlocks(groupId: string) {
    if (!groupId) {
      setAvailabilityBlocks([]);
      return;
    }
    const res = await fetch(
      `/api/groups/${encodeURIComponent(groupId)}/availability-blocks`,
      { cache: 'no-store' }
    );
    if (res.ok) {
      const data = await res.json();
      setAvailabilityBlocks(data.blocks ?? []);
    }
  }

  async function handleSaveAvailabilityBlock(draft: AvailabilityBlock) {
    if (!selectedGroupId) return;
    const res = await fetch(
      `/api/groups/${encodeURIComponent(selectedGroupId)}/availability-blocks`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo guardar el bloqueo');
      return;
    }
    const data = await res.json();
    if (data.block) {
      setAvailabilityBlocks((prev) => [data.block as AvailabilityBlock, ...prev]);
    } else {
      await loadAvailabilityBlocks(selectedGroupId);
    }
    setStatusMessage('Bloqueo guardado en Neon');
  }

  async function handleDeleteAvailabilityBlock(blockId: string) {
    if (!selectedGroupId) return;
    const res = await fetch(
      `/api/groups/${encodeURIComponent(selectedGroupId)}/availability-blocks?blockId=${encodeURIComponent(blockId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo eliminar el bloqueo');
      return;
    }
    setAvailabilityBlocks((prev) => prev.filter((b) => b.id !== blockId));
    setStatusMessage('Bloqueo eliminado');
  }

  async function handleSaveMemberProfile(next: MemberProfileDetails) {
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: next.username ?? null,
        phone: next.phone ?? null,
        avatar_url: next.avatarUrl ?? null,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo guardar el perfil');
      return;
    }

    const data = await res.json();
    const updated = data.user as SessionUser;
    setUser((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
    setMembers((prev) =>
      prev.map((m) =>
        m.user_id === updated.id
          ? {
              ...m,
              username: updated.username,
              phone: updated.phone,
              avatar_url: updated.avatar_url,
            }
          : m
      )
    );
    setStatusMessage('Perfil guardado en Neon');
  }

  async function loadGroupContent(
    groupId: string,
    preferredSetlistId?: string,
    currentSelectedSetlistId?: string
  ) {
    if (!groupId) {
      setSetlists([]);
      setSelectedSetlistId('');
      setItems([]);
      setSongs([]);
      setFavoriteSongIds([]);
      setSubmittedSongIds([]);
      setAvailabilityBlocks([]);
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

      const serverFavIds: string[] = Array.isArray(sData.favorite_song_ids)
        ? sData.favorite_song_ids
        : loadedSongs.filter((s) => Boolean(s.is_favorite)).map((s) => s.id);

      setFavoriteSongIds(serverFavIds);
      try {
        window.localStorage.setItem(FAVORITE_SONGS_KEY, JSON.stringify(serverFavIds));
      } catch {
        // Ignorar errores de escritura
      }

      const serverSubmittedIds: string[] = Array.isArray(sData.submitted_song_ids)
        ? sData.submitted_song_ids
        : loadedSongs
            .filter(
              (s) =>
                Boolean(s.has_library_submission) ||
                s.library_status === 'pending' ||
                s.library_status === 'approved'
            )
            .map((s) => s.id);

      setSubmittedSongIds(serverSubmittedIds);
      try {
        window.sessionStorage.setItem(
          SUBMITTED_SONGS_SESSION_KEY,
          JSON.stringify(serverSubmittedIds)
        );
      } catch {
        // Ignorar errores de escritura
      }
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
        const baselineId = currentSelectedSetlistId ?? selectedSetlistIdRef.current;
        await loadSetlistDetail(targetId, targetId === baselineId);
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

    const prevGroupId = selectedGroupIdRef.current;
    const nextGroupId =
      preferredGroupId && list.some((g) => g.id === preferredGroupId)
        ? preferredGroupId
        : prevGroupId && list.some((g) => g.id === prevGroupId)
          ? prevGroupId
          : list[0]?.id || '';

    setSelectedGroupId(nextGroupId);
    if (nextGroupId) {
      const prevSetlistId =
        nextGroupId === prevGroupId ? selectedSetlistIdRef.current : undefined;
      await Promise.all([
        loadGroupContent(nextGroupId, preferredSetlistId, prevSetlistId),
        loadGroupMembers(nextGroupId),
        loadAvailabilityBlocks(nextGroupId),
      ]);
    } else {
      setSetlists([]);
      setSelectedSetlistId('');
      setItems([]);
      setSongs([]);
      setMembers([]);
      setAvailabilityBlocks([]);
    }
  }

  async function handleSelectGroup(groupId: string) {
    setOpenSongMenuId(null);
    setSongToSubmitToLibrary(null);
    setEventBuilderOpen(false);
    setPdfModalOpen(false);
    setRawChordProModalOpen(false);
    setAssigningSlotId(null);
    setShowAddSongQuickBar(false);
    setSelectedGroupId(groupId);
    setSelectedIndex(0);
    setLiveKeyOverride(null);
    setLastSyncedAt(0);
    setGroupFeedback('');
    setMemberSearch('');
    setEventSubView('overview');
    setEditingEvent(false);
    setEditingItemId(null);
    await Promise.all([
      loadGroupContent(groupId, undefined, ''),
      loadGroupMembers(groupId),
      loadAvailabilityBlocks(groupId),
    ]);
  }

  async function loadSetlistDetail(id: string, preserveIndex = false) {
    setSelectedSetlistId(id);
    setAssigningSlotId(null);
    if (!preserveIndex) {
      setLiveKeyOverride(null);
      setLastSyncedAt(0);
      setEditingEvent(false);
      setEditingItemId(null);
      setShowAddSongQuickBar(false);
    }
    const [res, remoteMeta] = await Promise.all([
      fetch(`/api/setlists/${id}`, { cache: 'no-store' }),
      fetchEventMeta(id),
    ]);
    if (remoteMeta) {
      setEventMetaMap((prev) => ({
        ...prev,
        [id]: remoteMeta,
      }));
    }
    if (res.ok) {
      const data = await res.json();
      const nextItems: SetlistItemView[] = data.items ?? [];
      setItems(nextItems);
      setSelectedIndex((prev) =>
        preserveIndex ? Math.max(0, Math.min(nextItems.length - 1, prev)) : 0
      );
    }
  }

  syncRef.current = async () => {
    const groupId = selectedGroupId;
    if (!groupId) return;

    const activeId = selectedSetlistIdRef.current || selectedSetlistId;
    const requestedAt = Date.now();

    await Promise.all([
      loadGroupContent(
        groupId,
        activeId || undefined,
        activeId || undefined
      ),
      loadGroupMembers(groupId),
      loadAvailabilityBlocks(groupId),
      activeId
        ? fetchEventMeta(activeId).then((remoteMeta) => {
            if (!remoteMeta) return;
            const currentId = selectedSetlistIdRef.current || selectedSetlistId;
            if (currentId !== activeId) return;
            setEventMetaMap((prev) => {
              const existing = prev[activeId];
              if (existing?._updatedAt && existing._updatedAt > requestedAt) {
                return prev;
              }
              return { ...prev, [activeId]: remoteMeta };
            });
          })
        : Promise.resolve(),
    ]);
  };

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
    setSongsSubTab('repertorio');
    setEventBuilderOpen(false);
    setPdfModalOpen(false);
    setRawChordProModalOpen(false);
    setStageMode(false);
    setStageForceDark(false);
    setSettingsOpen(false);
    setNotificationsOpen(false);
    setBlockModalOpen(false);
    setInviteModalOpen(false);
    setRolesModalOpen(false);
    setAssigningSlotId(null);
    setShowAddSongQuickBar(false);
    setMemberSearch('');
    setGroups([]);
    setSelectedGroupId('');
    setMembers([]);
    setSelectedMemberId('');
    setAvailabilityBlocks([]);
    setItems([]);
    setSetlists([]);
    setSelectedSetlistId('');
    setSongs([]);
    setFavoriteSongIds([]);
    setOpenSongMenuId(null);
    setSongToSubmitToLibrary(null);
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
    setGroupFeedback(`Grupo "${data.group.name}" creado como Propietario`);
    await loadGroupsAndInit(data.group.id);
  }

  async function handleRenameGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGroupId || !renameGroupName.trim() || !canManageGroup) return;
    setGroupFeedback('');

    const res = await fetch(`/api/groups/${selectedGroupId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: renameGroupName.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setGroupFeedback(data.error || 'No se pudo renombrar el grupo');
      return;
    }

    setGroupFeedback('Nombre del grupo actualizado');
    await loadGroupsAndInit(selectedGroupId);
  }

  async function handleRotateInviteCode() {
    if (!selectedGroupId || !canManageGroup) return;
    setGroupFeedback('');

    const res = await fetch(`/api/groups/${selectedGroupId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rotate_invite_code: true }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setGroupFeedback(data.error || 'No se pudo rotar el código');
      return;
    }

    setGroupFeedback(`Nuevo código: ${data.group?.invite_code ?? 'actualizado'}`);
    await loadGroupsAndInit(selectedGroupId);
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
    setGroupFeedback(`Te uniste a "${data.group.name}" como Miembro`);
    await loadGroupsAndInit(data.group.id);
  }

  async function handleChangeMemberRole(memberUserId: string, nextRole: GroupRole) {
    if (!selectedGroupId || !canAssignAdmin) return;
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

    setGroupFeedback(`Rol actualizado a ${ROLE_LABELS[nextRole]}`);
    await Promise.all([loadGroupMembers(selectedGroupId), loadGroupsAndInit(selectedGroupId)]);
  }

  async function handleRemoveMember(memberUserId: string, memberName: string) {
    if (!selectedGroupId || !canRemoveMembers) return;
    if (!window.confirm(`¿Quitar a ${memberName} del grupo?`)) return;
    setGroupFeedback('');

    const res = await fetch(
      `/api/groups/${selectedGroupId}/members?memberUserId=${encodeURIComponent(memberUserId)}`,
      { method: 'DELETE' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setGroupFeedback(data.error || 'No se pudo quitar al miembro');
      return;
    }

    setGroupFeedback(`${memberName} fue removido del grupo`);
    await Promise.all([loadGroupMembers(selectedGroupId), loadGroupsAndInit(selectedGroupId)]);
  }

  const activeItem = items[selectedIndex] ?? null;
  const activeSongRecord = useMemo(
    () => (activeItem ? songs.find((s) => s.id === activeItem.song_id) ?? null : null),
    [activeItem, songs]
  );

  const selectedMember = useMemo(
    () => members.find((m) => m.user_id === selectedMemberId) ?? members[0] ?? null,
    [members, selectedMemberId]
  );

  const memberBlocks = useMemo(
    () =>
      selectedMember
        ? availabilityBlocks.filter((b) => {
            const blockWithSnake = b as AvailabilityBlock & { user_id?: string };
            return (b.userId ?? blockWithSnake.user_id) === selectedMember.user_id;
          })
        : [],
    [availabilityBlocks, selectedMember]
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

  async function persistBuilderEvent(payload: EventDraftPayload, isDraft: boolean) {
    if (!canManageEvents || !selectedGroupId) return;

    const notesSummary = [
      payload.location ? `Lugar: ${payload.location}` : null,
      isDraft ? 'Estado: Borrador' : 'Estado: Publicado',
    ]
      .filter(Boolean)
      .join(' · ');

    const res = await fetch('/api/setlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: payload.title,
        event_date: payload.date || null,
        notes: notesSummary || null,
        group_id: selectedGroupId,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo guardar el evento');
      return;
    }

    const created = await res.json();
    const createdId = created.setlist.id as string;

    const createdMeta: EventMeta = {
      time: payload.time || '08:00',
      location: payload.location || 'Iglesia',
      status: 'programado',
      reminders: payload.reminders,
      rehearsals: payload.rehearsals,
      isDraft,
      coverUrl: payload.coverUrl,
      slots: payload.slots,
      _updatedAt: Date.now(),
    };
    setEventMetaMap((prev) => ({ ...prev, [createdId]: createdMeta }));
    void persistEventMeta(createdId, createdMeta);

    if (!isDraft) {
      const assignedIds = payload.slots
        .map((s) => s.userId)
        .filter((id): id is string => Boolean(id));
      if (assignedIds.length > 0) {
        const inviteNotif: AppNotification = {
          id: `evt-inv-${createdId}-${Date.now()}`,
          kind: 'event',
          title: `Evento publicado: ${payload.title}`,
          body: `Se registraron ${assignedIds.length} participante(s) asignado(s).`,
          createdAt: new Date().toISOString(),
          read: false,
          groupId: selectedGroupId,
          targetNav: 'eventos',
        };
        setNotifications((prev) => [inviteNotif, ...prev]);
      }
    }

    setEventBuilderOpen(false);
    setEventSubView('overview');
    setActiveNav('eventos');
    setStatusMessage(isDraft ? 'Borrador de evento guardado' : 'Evento publicado');
    await loadGroupContent(selectedGroupId, createdId, selectedSetlistId || undefined);
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!newSetlistName.trim() || !canManageEvents || !selectedGroupId) return;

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
      const createdId = created.setlist.id as string;
      const quickMeta: EventMeta = {
        time: newEventTime || '08:00',
        location: newEventLocation.trim() || 'Iglesia',
        status: 'programado',
        reminders: [],
        rehearsals: [],
        isDraft: false,
        coverUrl: null,
        slots: [],
        _updatedAt: Date.now(),
      };
      setEventMetaMap((prev) => ({ ...prev, [createdId]: quickMeta }));
      void persistEventMeta(createdId, quickMeta);
      setNewSetlistName('');
      setNewSetlistDate('');
      setEventSubView('overview');
      setStatusMessage('Evento creado');
      await loadGroupContent(selectedGroupId, createdId, selectedSetlistId || undefined);
    }
  }

  function startEditingActiveEvent() {
    if (!activeEvent) return;
    setEditEventName(activeEvent.name);
    setEditEventDate(activeEvent.event_date ? activeEvent.event_date.slice(0, 10) : '');
    setEditEventTime(activeEventMeta.time);
    setEditEventLocation(activeEventMeta.location);
    setEditingEvent(true);
  }

  async function handleSaveEventEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeEvent || !canManageEvents || !editEventName.trim()) return;

    const res = await fetch(`/api/setlists/${activeEvent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editEventName.trim(),
        event_date: editEventDate || null,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo actualizar el evento');
      return;
    }

    const updatedMeta: EventMeta = {
      ...DEFAULT_EVENT_META,
      ...(eventMetaMap[activeEvent.id] ?? {}),
      time: editEventTime || '08:00',
      location: editEventLocation.trim() || 'Iglesia',
      _updatedAt: Date.now(),
    };
    setEventMetaMap((prev) => ({ ...prev, [activeEvent.id]: updatedMeta }));
    void persistEventMeta(activeEvent.id, updatedMeta);
    setEditingEvent(false);
    setStatusMessage('Evento actualizado');
    await loadGroupContent(selectedGroupId, activeEvent.id, selectedSetlistId || undefined);
  }

  async function handleDuplicateEvent(ev: SetlistSummary) {
    if (!canManageEvents || !selectedGroupId) return;

    const detailRes = await fetch(`/api/setlists/${ev.id}`, { cache: 'no-store' });
    const detail = detailRes.ok ? await detailRes.json() : { items: [] };

    const createRes = await fetch('/api/setlists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `${ev.name} (Copia)`,
        event_date: ev.event_date || null,
        group_id: selectedGroupId,
      }),
    });

    if (!createRes.ok) return;
    const created = await createRes.json();
    const newId = created.setlist.id as string;

    const sourceMeta = { ...DEFAULT_EVENT_META, ...(eventMetaMap[ev.id] ?? {}) };
    const clonedMeta: EventMeta = {
      ...sourceMeta,
      status: 'programado',
      isDraft: false,
      _updatedAt: Date.now(),
    };
    setEventMetaMap((prev) => ({ ...prev, [newId]: clonedMeta }));
    void persistEventMeta(newId, clonedMeta);

    for (const it of detail.items ?? []) {
      await fetch(`/api/setlists/${newId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          song_id: it.song_id,
          position: it.position,
          target_key: it.effective_key !== it.original_key ? it.effective_key : null,
          bpm_override: it.effective_bpm ?? null,
          director_cues: it.director_cues ?? null,
        }),
      });
    }

    setStatusMessage(`Evento "${ev.name}" duplicado`);
    await loadGroupContent(selectedGroupId, newId, selectedSetlistId || undefined);
  }

  async function handleDeleteEvent(eventId: string) {
    if (!canManageEvents || !selectedGroupId) return;
    if (!window.confirm('¿Eliminar este evento y su setlist? Esta acción no se puede deshacer.')) return;

    const res = await fetch(`/api/setlists/${eventId}`, { method: 'DELETE' });
    const err = !res.ok ? await res.json().catch(() => ({})) : null;
    if (!res.ok) {
      setStatusMessage(err?.error || 'No se pudo eliminar el evento');
      return;
    }

    setEventMetaMap((prev) => {
      const next = { ...prev };
      delete next[eventId];
      return next;
    });
    setEditingEvent(false);
    setStatusMessage('Evento eliminado');
    await loadGroupContent(selectedGroupId, undefined, selectedSetlistId || undefined);
  }

  async function handleAddSongToSetlist(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSetlistId || !songToAddId || !canManageEvents) return;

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

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo agregar la canción al setlist');
      return;
    }

    setTargetKeyInput('');
    setBpmOverrideInput('');
    setCuesInput('');
    setShowAddSongQuickBar(false);
    setStatusMessage('Canción agregada al setlist del evento');
    await Promise.all([
      loadSetlistDetail(selectedSetlistId, true),
      loadGroupContent(selectedGroupId, selectedSetlistId, selectedSetlistId),
    ]);
  }

  async function handleAddMomentToSetlist() {
    if (!selectedSetlistId || !canManageEvents) return;
    const momentSong =
      songs.find((s) => /momento|bienvenida|oraci[oó]n|ofrenda/i.test(s.title)) ?? songs[0];

    if (!momentSong) {
      resetSongForm();
      setNewTitle('Momento / Bienvenida');
      setShowNewSongForm(true);
      setSongsSubTab('repertorio');
      setActiveNav('canciones');
      setStatusMessage('Crea una canción o momento en el repertorio para añadirlo al setlist');
      return;
    }

    const res = await fetch(`/api/setlists/${selectedSetlistId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        song_id: momentSong.id,
        director_cues: 'Momento / Transición',
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo añadir el momento');
      return;
    }

    setStatusMessage(`Momento añadido (${momentSong.title})`);
    await Promise.all([
      loadSetlistDetail(selectedSetlistId, true),
      loadGroupContent(selectedGroupId, selectedSetlistId, selectedSetlistId),
    ]);
  }

  async function handleRemoveItemFromEvent(itemId: string) {
    if (!canManageEvents || !selectedSetlistId) return;
    const res = await fetch(
      `/api/setlists/${selectedSetlistId}?itemId=${encodeURIComponent(itemId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudo quitar la canción del evento');
      return;
    }

    setStatusMessage('Canción quitada del evento');
    await Promise.all([
      loadSetlistDetail(selectedSetlistId),
      loadGroupContent(selectedGroupId, selectedSetlistId, selectedSetlistId),
    ]);
  }

  async function handleReorderItem(index: number, direction: -1 | 1) {
    if (!canManageEvents || !selectedSetlistId) return;
    const target = index + direction;
    if (target < 0 || target >= items.length) return;

    const previousItems = items;
    const previousIndex = selectedIndex;

    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const mapped = reordered.map((it, i) => ({ ...it, position: i + 1 }));
    setItems(mapped);
    setSelectedIndex(target);

    const res = await fetch(`/api/setlists/${selectedSetlistId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ordered_item_ids: mapped.map((it) => it.item_id) }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setItems(previousItems);
      setSelectedIndex(previousIndex);
      setStatusMessage(err.error || 'No se pudo reordenar el setlist');
    }
  }

  function startEditingItem(item: SetlistItemView) {
    setEditingItemId(item.item_id);
    setEditItemKey(item.effective_key);
    setEditItemBpm(item.effective_bpm ? String(item.effective_bpm) : '');
    setEditItemCues(item.director_cues ?? '');
  }

  async function handleSaveItemEdit(itemId: string) {
    if (!canManageEvents || !selectedSetlistId) return;
    const res = await fetch(
      `/api/setlists/${selectedSetlistId}?itemId=${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_key: editItemKey.trim() || null,
          bpm_override: editItemBpm ? Number(editItemBpm) : null,
          director_cues: editItemCues.trim() || null,
        }),
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatusMessage(err.error || 'No se pudieron guardar los ajustes de la canción');
      return;
    }

    setEditingItemId(null);
    setStatusMessage('Ajustes de la canción actualizados');
    await loadSetlistDetail(selectedSetlistId, true);
  }

  function startEditingSong(song: SongRecord) {
    const initialSections =
      Array.isArray(song.sections_json) && song.sections_json.length > 0
        ? song.sections_json
        : migrateLegacyChordProToSections(song.content_chordpro);

    setEditingSongId(song.id);
    setEditingSongRecord(song);
    setNewTitle(song.title);
    setNewArtist(song.artist ?? '');
    setNewOriginalKey(song.original_key);
    setNewBpm(song.bpm ? String(song.bpm) : '');
    setNewChordPro(song.content_chordpro);
    setDraftSections(initialSections);
    setEditorSyncToken((t) => t + 1);
    setSyncToGlobalLibrary(canSyncGlobal && Boolean(song.source_global_song_id));
    setShowNewSongForm(true);
    setSongsSubTab('repertorio');
    setActiveNav('canciones');
  }

  function resetSongForm() {
    setEditingSongId(null);
    setEditingSongRecord(null);
    setSyncToGlobalLibrary(false);
    setNewTitle('');
    setNewArtist('');
    setNewOriginalKey('G');
    setNewBpm('72');
    setNewChordPro(DEFAULT_CHORDPRO);
    setDraftSections(migrateLegacyChordProToSections(DEFAULT_CHORDPRO));
    setEditorSyncToken((t) => t + 1);
  }

  async function handleImportChordProFile(file: File) {
    try {
      const raw = await file.text();
      const titleMatch = raw.match(/\{(?:title|t)\s*:\s*([^}]+)\}/i);
      const artistMatch = raw.match(/\{(?:artist|a|subtitle|st)\s*:\s*([^}]+)\}/i);
      const keyMatch = raw.match(/\{(?:key|k)\s*:\s*([^}]+)\}/i);
      const tempoMatch = raw.match(/\{(?:tempo|bpm)\s*:\s*(\d+)\}/i);

      const cleanedChordPro = raw
        .replace(/\{(?:title|t|artist|a|subtitle|st|key|k|tempo|bpm)\s*:[^}]*\}\s*\r?\n?/gi, '')
        .trim();

      const fallbackTitle = file.name.replace(/\.(cho|chordpro|pro|txt)$/i, '');
      const parsedKey = keyMatch?.[1]?.trim();
      const finalChordPro = cleanedChordPro || raw.trim();

      resetSongForm();
      setNewTitle((titleMatch?.[1]?.trim() || fallbackTitle).slice(0, 180));
      setNewArtist(artistMatch?.[1]?.trim()?.slice(0, 140) ?? '');
      if (parsedKey && MUSICAL_KEYS.includes(parsedKey)) {
        setNewOriginalKey(parsedKey);
      }
      if (tempoMatch?.[1]) {
        setNewBpm(tempoMatch[1]);
      }
      setNewChordPro(finalChordPro);
      setDraftSections(migrateLegacyChordProToSections(finalChordPro));
      setEditorSyncToken((t) => t + 1);
      setShowNewSongForm(true);
      setRawChordProModalOpen(true);
      setSongsSubTab('repertorio');
      setActiveNav('canciones');
      setStatusMessage(`Importado "${file.name}". Revisa el texto o aplícalo a secciones.`);
    } catch {
      setStatusMessage('No se pudo leer el archivo ChordPro.');
    }
  }

  async function handleImportPdfFile(file: File) {
    setStatusMessage(`Extrayendo texto de "${file.name}"...`);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/songs/import-pdf', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.song) {
        setStatusMessage(data.error || 'No se pudo importar el PDF.');
        return;
      }

      const song = data.song as {
        title: string;
        artist: string;
        originalKey: string | null;
        bpm: string;
        chordpro: string;
      };

      resetSongForm();
      setNewTitle((song.title || file.name.replace(/\.pdf$/i, '')).slice(0, 180));
      setNewArtist((song.artist || '').slice(0, 140));
      if (song.originalKey && MUSICAL_KEYS.includes(song.originalKey)) {
        setNewOriginalKey(song.originalKey);
      }
      if (song.bpm) {
        setNewBpm(song.bpm);
      }
      setNewChordPro(song.chordpro);
      setDraftSections(migrateLegacyChordProToSections(song.chordpro));
      setEditorSyncToken((t) => t + 1);
      setShowNewSongForm(true);
      setRawChordProModalOpen(true);
      setSongsSubTab('repertorio');
      setActiveNav('canciones');
      setStatusMessage(`Importado "${file.name}". Revisa acordes y guarda.`);
    } catch {
      setStatusMessage('Error de red al importar el PDF.');
    }
  }

  async function persistSongPayload(payload: {
    title: string;
    artist: string | null;
    original_key: string;
    bpm: number | null;
    content_chordpro: string;
    sections_json: SongSectionBlock[];
    arrangement_json?: SetlistStructureRef[] | null;
  }) {
    if (!canManageSongs || !selectedGroupId) return;

    if (editingSongId) {
      const shouldSyncGlobal = canSyncGlobal && syncToGlobalLibrary;
      const res = await fetch(`/api/songs/${editingSongId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          sections_json: payload.sections_json,
          sync_global: shouldSyncGlobal,
        }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        resetSongForm();
        setShowNewSongForm(false);
        setRawChordProModalOpen(false);
        if (data?.syncedGlobal) {
          setLibraryRefreshKey((k) => k + 1);
          setStatusMessage('Canción actualizada en el repertorio y en la Biblioteca Global');
        } else if (shouldSyncGlobal) {
          setStatusMessage(
            'Canción actualizada en el repertorio (no se encontró coincidencia en Biblioteca Global)'
          );
        } else {
          setStatusMessage('Canción actualizada en el repertorio');
        }
        await loadGroupContent(
          selectedGroupId,
          selectedSetlistId || undefined,
          selectedSetlistId || undefined
        );
      }
      return;
    }

    const res = await fetch('/api/songs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        group_id: selectedGroupId,
      }),
    });

    if (res.ok) {
      const created = await res.json();
      resetSongForm();
      setShowNewSongForm(false);
      setRawChordProModalOpen(false);
      setStatusMessage(`Canción "${created.song.title}" guardada`);
      await loadGroupContent(
        selectedGroupId,
        selectedSetlistId || undefined,
        selectedSetlistId || undefined
      );
      setSongToAddId(created.song.id);
    }
  }

  async function handleSaveSectionEditorSong(updated: CueStageSong) {
    const title = updated.title.trim() || 'Canción sin título';
    const chordPro =
      updated.legacyChordPro?.trim() || sectionsToLegacyChordPro(updated.sections);

    await persistSongPayload({
      title,
      artist: updated.artist?.trim() || null,
      original_key: updated.key?.trim() || newOriginalKey || 'G',
      bpm: typeof updated.tempo === 'number' ? updated.tempo : null,
      content_chordpro: chordPro,
      sections_json: updated.sections,
      arrangement_json: updated.arrangement ?? null,
    });
  }

  async function handleDeleteSong(songId: string, title: string) {
    if (!hasGroupPermission(effectiveRole, 'delete_song') || !selectedGroupId) return;
    if (!window.confirm(`¿Eliminar "${title}" del repertorio del grupo?`)) return;

    const res = await fetch(`/api/songs/${songId}`, { method: 'DELETE' });
    if (res.ok) {
      if (editingSongId === songId) resetSongForm();
      setStatusMessage(`Canción "${title}" eliminada`);
      await loadGroupContent(selectedGroupId, selectedSetlistId || undefined, selectedSetlistId || undefined);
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
          }}
        >
          <div style={{ marginBottom: '14px' }}>
            <CueStageBrandMark dark={palette.isDark} />
          </div>

          <h1 style={{ margin: '0 0 6px', fontSize: '24px', fontWeight: 800 }}>
            {isRegister ? 'Crear cuenta' : 'Iniciar sesión'}
          </h1>
          <p style={{ margin: '0 0 18px', color: palette.textSecondary, fontSize: '14px' }}>
            {isRegister
              ? 'Al registrarte obtendrás tu propio grupo como Propietario y podrás unirte a otros grupos.'
              : 'Entra con tu correo y contraseña para gestionar eventos y setlists.'}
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
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: palette.textMuted, marginBottom: '6px' }}>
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
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: palette.textMuted, marginBottom: '6px' }}>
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
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: palette.textMuted, marginBottom: '6px' }}>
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
                <Link href="/forgot-password" style={{ fontSize: '13px', fontWeight: 600, color: palette.linkColor, textDecoration: 'none' }}>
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
              {loggingIn ? 'Procesando...' : isRegister ? 'Crear mi cuenta' : 'Entrar a CueStage'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (stageMode) {
    const isStageDark = stageForceDark || palette.isDark;
    const stageTheme: ResolvedTheme = isStageDark ? 'dark' : 'light';
    const stageChordColor = isStageDark ? settings.chordColorDark : settings.chordColorLight;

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
            <div style={{ fontSize: '12px', color: isStageDark ? '#facc15' : '#b45309', fontWeight: 800, letterSpacing: '0.1em' }}>
              CUESTAGE · STAGE MODE · {activeEvent ? `${activeEvent.name.toUpperCase()} · ` : ''}
              {ROLE_LABELS[effectiveRole].toUpperCase()}
            </div>
            <h1 style={{ margin: '4px 0 0', fontSize: '32px', fontWeight: 800 }}>
              {activeItem ? `${activeItem.position}. ${activeItem.title}` : 'Sin canción seleccionada'}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: isStageDark ? '#18181b' : '#fef3c7',
                border: isStageDark ? '2px solid #facc15' : '2px solid #d97706',
                color: isStageDark ? '#fde047' : '#92400e',
                padding: '6px 10px',
                borderRadius: '10px',
              }}
            >
              {canManageEvents ? (
                <>
                  <button
                    type="button"
                    disabled={!activeItem}
                    onClick={() => {
                      if (!activeItem) return;
                      const next = stepMusicalKey(displayedKey, -1);
                      const nextOverride = next === activeItem.effective_key ? null : next;
                      setLiveKeyOverride(nextOverride);
                      void publishLiveStageState(selectedIndex, nextOverride);
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '7px',
                      border: 'none',
                      fontWeight: 800,
                      fontSize: '16px',
                      cursor: activeItem ? 'pointer' : 'not-allowed',
                      backgroundColor: isStageDark ? '#27272a' : '#fde68a',
                      color: isStageDark ? '#fde047' : '#78350f',
                    }}
                  >
                    -1
                  </button>

                  <select
                    aria-label="Tono en vivo"
                    disabled={!activeItem}
                    value={normalizeKeyForStep(displayedKey)}
                    onChange={(e) => {
                      if (!activeItem) return;
                      const next = e.target.value;
                      const nextOverride = next === activeItem.effective_key ? null : next;
                      setLiveKeyOverride(nextOverride);
                      void publishLiveStageState(selectedIndex, nextOverride);
                    }}
                    className="mono"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'inherit',
                      fontSize: '18px',
                      fontWeight: 800,
                      cursor: activeItem ? 'pointer' : 'not-allowed',
                    }}
                  >
                    {MUSICAL_KEYS.map((k) => (
                      <option key={k} value={k} style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>
                        TONO: {k}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={!activeItem}
                    onClick={() => {
                      if (!activeItem) return;
                      const next = stepMusicalKey(displayedKey, 1);
                      const nextOverride = next === activeItem.effective_key ? null : next;
                      setLiveKeyOverride(nextOverride);
                      void publishLiveStageState(selectedIndex, nextOverride);
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '7px',
                      border: 'none',
                      fontWeight: 800,
                      fontSize: '16px',
                      cursor: activeItem ? 'pointer' : 'not-allowed',
                      backgroundColor: isStageDark ? '#27272a' : '#fde68a',
                      color: isStageDark ? '#fde047' : '#78350f',
                    }}
                  >
                    +1
                  </button>

                  {liveKeyOverride && activeItem && liveKeyOverride !== activeItem.effective_key && (
                    <button
                      type="button"
                      onClick={() => {
                        setLiveKeyOverride(null);
                        void publishLiveStageState(selectedIndex, null);
                      }}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '7px',
                        border: '1px solid currentColor',
                        background: 'transparent',
                        color: 'inherit',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Orig ({activeItem.effective_key})
                    </button>
                  )}
                </>
              ) : (
                <span className="mono" style={{ fontSize: '20px', fontWeight: 800, padding: '2px 6px' }}>
                  TONO: {displayedKey}
                </span>
              )}
            </div>

            {!canManageEvents && (
              <button
                type="button"
                onClick={() => setFollowDirector((v) => !v)}
                style={{
                  backgroundColor: followDirector ? '#16a34a' : isStageDark ? '#18181b' : '#f1f5f9',
                  color: followDirector ? '#ffffff' : isStageDark ? '#e2e8f0' : '#0f172a',
                  border: followDirector
                    ? '1px solid #16a34a'
                    : isStageDark
                      ? '1px solid #3f3f46'
                      : '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {followDirector ? 'Siguiendo al director' : 'Modo libre'}
              </button>
            )}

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
              <span className="mono" style={{ fontSize: '15px', minWidth: '46px', textAlign: 'center' }}>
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
                backgroundColor: stageForceDark ? '#facc15' : isStageDark ? '#18181b' : '#f8fafc',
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
              chordColor={stageChordColor}
            />
          ) : (
            <p style={{ fontSize: '22px', color: isStageDark ? '#a1a1aa' : '#64748b' }}>
              Selecciona una canción del setlist del evento.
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
              const nextIdx = Math.max(0, selectedIndex - 1);
              setLiveKeyOverride(null);
              setSelectedIndex(nextIdx);
              if (canManageEvents) void publishLiveStageState(nextIdx, null);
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
              const nextIdx = Math.min(items.length - 1, selectedIndex + 1);
              setLiveKeyOverride(null);
              setSelectedIndex(nextIdx);
              if (canManageEvents) void publishLiveStageState(nextIdx, null);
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

  const activeChordColor = palette.isDark ? settings.chordColorDark : settings.chordColorLight;

  const navItems: Array<{ id: NavSection; label: string; short: string }> = [
    { id: 'inicio', label: 'Inicio', short: 'IN' },
    { id: 'calendario', label: 'Calendario', short: 'CL' },
    { id: 'eventos', label: 'Eventos', short: 'EV' },
    { id: 'canciones', label: 'Canciones', short: 'CN' },
    { id: 'grupos', label: 'Grupos', short: 'GR' },
  ];

  return (
    <div
      className="cs-shell"
      style={{
        backgroundColor: palette.pageBg,
        color: palette.textPrimary,
      }}
    >
      <aside
        className="cs-sidebar"
        style={{
          backgroundColor: palette.railBg,
          borderRight: `1px solid ${palette.borderColor}`,
          padding: '20px 14px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '20px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          <div style={{ padding: '0 6px' }}>
            <CueStageBrandMark dark={palette.isDark} />
            <div style={{ fontSize: '11px', color: palette.textSecondary, marginTop: '6px' }}>
              {activeGroup ? activeGroup.name : 'Sin grupo'}
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {navItems.map((item) => {
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setEventBuilderOpen(false);
                    setActiveNav(item.id);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontWeight: active ? 800 : 600,
                    fontSize: '14px',
                    backgroundColor: active ? palette.pillBg : 'transparent',
                    color: active ? palette.pillText : palette.textMuted,
                  }}
                >
                  <span
                    className="mono"
                    style={{
                      fontSize: '11px',
                      width: '24px',
                      height: '24px',
                      borderRadius: '7px',
                      display: 'grid',
                      placeItems: 'center',
                      backgroundColor: active ? palette.railBg : palette.subtleSurface,
                      border: `1px solid ${palette.borderColor}`,
                    }}
                  >
                    {item.short}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div style={{ borderTop: `1px solid ${palette.borderColor}`, paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <TunerDrawer variant={resolvedTheme} theme={resolvedTheme} />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              style={{
                backgroundColor: palette.secondaryBtnBg,
                color: palette.textPrimary,
                border: `1px solid ${palette.secondaryBtnBorder}`,
                padding: '10px 14px',
                borderRadius: '9px',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '13px',
                textAlign: 'left',
              }}
            >
              Ajustes
            </button>
            <SettingsModal
              hideTrigger
              open={settingsOpen}
              onOpenChange={setSettingsOpen}
              theme={resolvedTheme}
              settings={settings}
              userEmail={user.email}
              userName={user.name}
              groupName={activeGroup?.name ?? null}
              roleLabel={ROLE_LABELS[effectiveRole]}
              onUpdate={updateSetting}
              onReset={resetSettings}
              onLogout={handleLogout}
            />
          </div>
        </div>

        <div style={{ borderTop: `1px solid ${palette.borderColor}`, paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ padding: '0 6px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>{user.name}</div>
            <div style={{ fontSize: '11px', color: palette.textSecondary }}>
              {ROLE_LABELS[effectiveRole]}
            </div>
          </div>
          {isReviewer && <AdminUsersModal theme={resolvedTheme} />}
          <button
            type="button"
            onClick={handleLogout}
            style={{
              backgroundColor: palette.subtleSurface,
              color: palette.textSecondary,
              border: `1px solid ${palette.borderColor}`,
              padding: '9px 12px',
              borderRadius: '9px',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '12px',
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="cs-main">
        <div style={{ maxWidth: '1320px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <header
            style={{
              ...palette.cardStyle,
              padding: '14px 20px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', minWidth: 0 }}>
              <span style={{ fontSize: '13px', fontWeight: 800, color: palette.textSecondary }}>
                {activeNav === 'inicio' && 'Inicio'}
                {activeNav === 'calendario' && 'Inicio > Horario'}
                {activeNav === 'eventos' && (
                  <>
                    Eventos{eventBuilderOpen ? ' > Nuevo evento' : activeEvent ? ` > ${activeEvent.name}` : ''}
                  </>
                )}
                {activeNav === 'canciones' && 'Canciones y Biblioteca'}
                {activeNav === 'grupos' && 'Grupos y roles'}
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
                    maxWidth: '100%',
                  }}
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({ROLE_LABELS[normalizeGroupRole(g.my_role)]})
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

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {statusMessage && (
                <span style={{ fontSize: '13px', color: palette.statusText, fontWeight: 600 }}>
                  {statusMessage}
                </span>
              )}

              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  aria-label="Notificaciones"
                  onClick={() => setNotificationsOpen((v) => !v)}
                  style={{
                    position: 'relative',
                    width: '38px',
                    height: '38px',
                    borderRadius: '999px',
                    border: `1px solid ${palette.secondaryBtnBorder}`,
                    backgroundColor: palette.secondaryBtnBg,
                    color: palette.textPrimary,
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    fontSize: '16px',
                  }}
                >
                  🔔
                  {unreadNotificationsCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '6px',
                        right: '7px',
                        width: '9px',
                        height: '9px',
                        borderRadius: '999px',
                        backgroundColor: '#ef4444',
                      }}
                    />
                  )}
                </button>

                {notificationsOpen && (
                  <>
                    <div
                      aria-hidden="true"
                      onClick={() => setNotificationsOpen(false)}
                      style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(2, 6, 23, 0.35)',
                        zIndex: 75,
                      }}
                    />
                    <div
                      role="dialog"
                      aria-label="Centro de notificaciones"
                      className="cs-notif-popover"
                      style={{
                        ...palette.cardStyle,
                        padding: '14px',
                        zIndex: 80,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong style={{ fontSize: '14px' }}>
                          Notificaciones {unreadNotificationsCount > 0 ? `(${unreadNotificationsCount})` : ''}
                        </strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: palette.linkColor,
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Marcar leídas
                          </button>
                          <button
                            type="button"
                            aria-label="Cerrar notificaciones"
                            onClick={() => setNotificationsOpen(false)}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: palette.textSecondary,
                              fontSize: '16px',
                              lineHeight: 1,
                              cursor: 'pointer',
                              padding: '0 2px',
                            }}
                          >
                            ×
                          </button>
                        </div>
                      </div>

                      {notifications.length === 0 ? (
                        <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                          No tienes notificaciones por ahora.
                        </p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
                          {notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={async () => {
                                markNotificationRead(n.id);
                                setNotificationsOpen(false);
                                if (n.groupId && n.groupId !== selectedGroupId) {
                                  await handleSelectGroup(n.groupId);
                                }
                                if (n.targetNav) {
                                  setEventBuilderOpen(false);
                                  setActiveNav(n.targetNav);
                                }
                              }}
                              style={{
                                textAlign: 'left',
                                padding: '10px 12px',
                                borderRadius: '10px',
                                border: `1px solid ${n.read ? palette.borderColor : '#2563eb'}`,
                                backgroundColor: n.read ? palette.subtleSurface : palette.activeSetlistBg,
                                color: palette.textPrimary,
                                cursor: 'pointer',
                              }}
                            >
                              <div style={{ fontSize: '13px', fontWeight: 800 }}>
                                {n.kind === 'invite' ? '✉️ ' : '• '}
                                {n.title}
                              </div>
                              <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '2px' }}>
                                {n.body}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        style={{
                          borderTop: `1px solid ${palette.borderColor}`,
                          paddingTop: '10px',
                          display: 'flex',
                          gap: '6px',
                        }}
                      >
                        <input
                          placeholder="Simular invitación a grupo..."
                          value={inviteTestGroupName}
                          onChange={(e) => setInviteTestGroupName(e.target.value)}
                          style={{ ...palette.inputStyle, padding: '7px 10px', fontSize: '12px' }}
                        />
                        <button
                          type="button"
                          onClick={() => pushMockInviteNotification(inviteTestGroupName)}
                          style={{
                            backgroundColor: palette.primaryCtaBg,
                            color: '#fff',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '0 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Probar
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {canManageSongs && (
                <button
                  type="button"
                  onClick={() => {
                    resetSongForm();
                    setEventBuilderOpen(false);
                    setSongsSubTab('repertorio');
                    setActiveNav('canciones');
                    setShowNewSongForm((v) => !v);
                  }}
                  style={{
                    backgroundColor: palette.newSongBtnBg,
                    color: palette.newSongBtnText,
                    border: `1px solid ${palette.newSongBtnBorder}`,
                    padding: '9px 14px',
                    borderRadius: '9px',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '13px',
                  }}
                >
                  + Nueva canción
                </button>
              )}

              {activeNav !== 'eventos' && (
                <button
                  type="button"
                  onClick={openStageMode}
                  style={{
                    backgroundColor: palette.stageBtnBg,
                    color: palette.stageBtnText,
                    border: 'none',
                    padding: '9px 16px',
                    borderRadius: '9px',
                    cursor: 'pointer',
                    fontWeight: 800,
                    fontSize: '13px',
                  }}
                >
                  Iniciar evento
                </button>
              )}
            </div>
          </header>

          {/* SECCIÓN: INICIO */}
          {activeNav === 'inicio' && (
            <div className="cs-home-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
                <section
                  style={{
                    ...palette.cardStyle,
                    padding: '32px 24px',
                    minHeight: '320px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    gap: '12px',
                  }}
                >
                  {activeEvent ? (
                    <>
                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: 800,
                          padding: '4px 12px',
                          borderRadius: '999px',
                          backgroundColor: palette.pillBg,
                          color: palette.pillText,
                        }}
                      >
                        PRÓXIMO EVENTO
                      </span>
                      <h2
                        style={{
                          margin: 0,
                          fontSize: '26px',
                          fontWeight: 800,
                          maxWidth: '100%',
                          overflowWrap: 'anywhere',
                          wordBreak: 'break-word',
                        }}
                      >
                        {activeEvent.name}
                      </h2>
                      <p style={{ margin: 0, color: palette.textSecondary, fontSize: '14px' }}>
                        {activeEvent.event_date ? activeEvent.event_date.slice(0, 10) : 'Sin fecha'} · {activeEventMeta.time} · {activeEventMeta.location} · {items.length} canciones
                      </p>
                      <div style={{ display: 'flex', gap: '10px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                        <button
                          type="button"
                          onClick={openStageMode}
                          style={{
                            backgroundColor: palette.primaryCtaBg,
                            color: '#ffffff',
                            border: 'none',
                            padding: '11px 20px',
                            borderRadius: '10px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          Iniciar evento
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEventBuilderOpen(false);
                            setActiveNav('eventos');
                            setEventSubView('setlist');
                          }}
                          style={{
                            backgroundColor: palette.subtleSurface,
                            color: palette.textPrimary,
                            border: `1px solid ${palette.borderColor}`,
                            padding: '11px 18px',
                            borderRadius: '10px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Ver setlist →
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>Planifica tu primer evento</h2>
                      <p style={{ margin: 0, maxWidth: '420px', color: palette.textSecondary, fontSize: '14px' }}>
                        Arma el setlist con canciones y momentos, y luego invita a los participantes de tu equipo.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEventSubView('overview');
                          setEventBuilderOpen(true);
                          setActiveNav('eventos');
                        }}
                        style={{
                          marginTop: '6px',
                          backgroundColor: palette.primaryCtaBg,
                          color: '#ffffff',
                          border: 'none',
                          padding: '11px 20px',
                          borderRadius: '10px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Nuevo evento
                      </button>
                    </>
                  )}
                </section>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: palette.textSecondary }}>Empezar</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setEventSubView('overview');
                        setEventBuilderOpen(true);
                        setActiveNav('eventos');
                      }}
                      style={{ ...palette.cardStyle, padding: '16px', textAlign: 'left', cursor: 'pointer' }}
                    >
                      <div style={{ fontWeight: 800, fontSize: '14px' }}>Nuevo evento</div>
                      <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '4px' }}>
                        Organiza fecha, lugar y setlist
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        resetSongForm();
                        setSongsSubTab('repertorio');
                        setActiveNav('canciones');
                        setShowNewSongForm(true);
                      }}
                      style={{ ...palette.cardStyle, padding: '16px', textAlign: 'left', cursor: 'pointer' }}
                    >
                      <div style={{ fontWeight: 800, fontSize: '14px' }}>Añadir canciones</div>
                      <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '4px' }}>
                        Edita por secciones o importa ChordPro / PDF
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveNav('grupos');
                        if (canInviteMembers) setInviteModalOpen(true);
                      }}
                      style={{ ...palette.cardStyle, padding: '16px', textAlign: 'left', cursor: 'pointer' }}
                    >
                      <div style={{ fontWeight: 800, fontSize: '14px' }}>Invitar miembros</div>
                      <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '4px' }}>
                        Comparte el código de tu equipo
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 }}>
                <button
                  type="button"
                  onClick={() => setActiveNav('grupos')}
                  style={{ ...palette.cardStyle, padding: '18px', textAlign: 'left', cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', backgroundColor: palette.subtleSurface, color: palette.textSecondary }}>
                      Equipo actual
                    </span>
                    <span style={{ color: palette.textSecondary }}>›</span>
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 800 }}>{activeGroup?.name ?? 'Sin grupo'}</div>
                  <div style={{ fontSize: '13px', color: palette.textSecondary, marginTop: '2px' }}>
                    {members.length} miembros
                  </div>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '12px', alignItems: 'center' }}>
                    {members.slice(0, 3).map((m) => (
                      <span
                        key={m.user_id}
                        className="mono"
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '999px',
                          backgroundColor: palette.pillBg,
                          color: palette.pillText,
                          fontSize: '11px',
                          fontWeight: 800,
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {m.name.slice(0, 2).toUpperCase()}
                      </span>
                    ))}
                    {members.length > 3 && (
                      <span style={{ fontSize: '12px', color: palette.textSecondary, fontWeight: 700 }}>
                        +{members.length - 3}
                      </span>
                    )}
                  </div>
                </button>

                <section style={{ ...palette.cardStyle, padding: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <strong style={{ fontSize: '15px' }}>
                      {new Intl.DateTimeFormat('es-CO', { month: 'short', day: 'numeric' }).format(new Date())}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setActiveNav('calendario')}
                      style={{ border: 'none', background: 'transparent', color: palette.textSecondary, fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Horario ›
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center' }}>
                    {weekStripDays.map((d) => (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => setActiveNav('calendario')}
                        style={{
                          border: 'none',
                          borderRadius: '10px',
                          padding: '6px 2px',
                          cursor: 'pointer',
                          backgroundColor: d.isToday ? palette.primaryCtaBg : 'transparent',
                          color: d.isToday ? '#ffffff' : palette.textPrimary,
                        }}
                      >
                        <div style={{ fontSize: '11px', opacity: 0.75 }}>{d.label}</div>
                        <div style={{ fontSize: '13px', fontWeight: 800 }}>{d.dayNum}</div>
                        {d.hasEvent && (
                          <div
                            style={{
                              width: '5px',
                              height: '5px',
                              borderRadius: '999px',
                              margin: '2px auto 0',
                              backgroundColor: d.isToday ? '#ffffff' : '#2563eb',
                            }}
                          />
                        )}
                      </button>
                    ))}
                  </div>
                </section>

                <button
                  type="button"
                  onClick={() => {
                    setOnlyFavorites(true);
                    setActiveNav('canciones');
                  }}
                  style={{ ...palette.cardStyle, padding: '18px', textAlign: 'left', cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: palette.textSecondary }}>
                      Canciones guardadas
                    </span>
                    <span>♡</span>
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 800, marginTop: '6px' }}>
                    {favoriteSongIds.length}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  style={{ ...palette.cardStyle, padding: '18px', textAlign: 'center', cursor: 'pointer' }}
                >
                  <div style={{ fontSize: '14px', fontWeight: 800 }}>
                    {unreadNotificationsCount > 0
                      ? `${unreadNotificationsCount} notificación(es) sin leer`
                      : 'Sin notificaciones pendientes'}
                  </div>
                  <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '4px' }}>
                    Invitaciones a grupos y avisos del equipo aparecen aquí
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* SECCIÓN: CALENDARIO */}
          {activeNav === 'calendario' && (
            <ScheduleCalendar
              theme={resolvedTheme}
              isDirector={canManageEvents}
              blocks={availabilityBlocks}
              events={setlists.map((sl) => {
                const meta = { ...DEFAULT_EVENT_META, ...(eventMetaMap[sl.id] ?? {}) };
                return {
                  id: sl.id,
                  name: sl.name,
                  event_date: sl.event_date,
                  song_count: sl.song_count,
                  time: meta.time,
                  location: meta.location,
                  status: meta.status,
                };
              })}
              onSelectEvent={async (eventId) => {
                setEventBuilderOpen(false);
                setEventSubView('overview');
                setActiveNav('eventos');
                await loadSetlistDetail(eventId);
              }}
              onStartEvent={async (eventId) => {
                await loadSetlistDetail(eventId);
                openStageMode();
              }}
              onCreateEventForDate={(dateIso) => {
                setNewSetlistDate(dateIso);
                setEventBuilderOpen(true);
                setActiveNav('eventos');
              }}
              onOpenBlockModal={(dateIso) => {
                setBlockDefaultDate(dateIso);
                setBlockModalOpen(true);
              }}
              onDeleteBlock={(blockId) => {
                void handleDeleteAvailabilityBlock(blockId);
              }}
            />
          )}

          {/* SECCIÓN: EVENTOS */}
          {activeNav === 'eventos' && eventBuilderOpen && canManageEvents && (
            <EventBuilderView
              theme={resolvedTheme}
              members={members.map((m) => ({
                user_id: m.user_id,
                name: m.name,
                role: ROLE_LABELS[normalizeGroupRole(m.role)],
              }))}
              initialValue={{
                date: newSetlistDate,
                time: newEventTime,
                location: newEventLocation,
              }}
              onCancel={() => setEventBuilderOpen(false)}
              onSaveDraft={(payload) => persistBuilderEvent(payload, true)}
              onPublish={(payload) => persistBuilderEvent(payload, false)}
            />
          )}

          {activeNav === 'eventos' && !eventBuilderOpen && (
            <div className="cs-events-grid">
              <aside style={{ ...palette.cardStyle, padding: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px' }}>
                  <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>Eventos</h2>
                  {canManageEvents && selectedGroupId && (
                    <button
                      type="button"
                      onClick={() => setEventBuilderOpen(true)}
                      style={{
                        backgroundColor: palette.primaryCtaBg,
                        color: '#ffffff',
                        border: 'none',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + Nuevo evento
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                  {setlists.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                      No hay eventos creados aún.
                    </p>
                  ) : (
                    setlists.map((ev) => {
                      const active = ev.id === selectedSetlistId;
                      const meta = { ...DEFAULT_EVENT_META, ...(eventMetaMap[ev.id] ?? {}) };
                      return (
                        <div
                          key={ev.id}
                          style={{
                            borderRadius: '10px',
                            border: active ? '1.5px solid #2563eb' : `1px solid ${palette.borderColor}`,
                            backgroundColor: active ? palette.activeSetlistBg : palette.subtleSurface,
                            padding: '10px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEventSubView('overview');
                              loadSetlistDetail(ev.id);
                            }}
                            style={{
                              textAlign: 'left',
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              color: palette.textPrimary,
                              cursor: 'pointer',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 700, fontSize: '14px' }}>{ev.name}</span>
                              {meta.isDraft && (
                                <span
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    padding: '2px 7px',
                                    borderRadius: '999px',
                                    backgroundColor: palette.keyBadgeBg,
                                    color: palette.keyBadgeText,
                                  }}
                                >
                                  Borrador
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '3px' }}>
                              {ev.event_date ? ev.event_date.slice(0, 10) : 'Sin fecha'} · {meta.time} · {ev.song_count} canciones
                            </div>
                          </button>

                          {canManageEvents && (
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => handleDuplicateEvent(ev)}
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  border: `1px solid ${palette.secondaryBtnBorder}`,
                                  backgroundColor: palette.secondaryBtnBg,
                                  color: palette.textSecondary,
                                  cursor: 'pointer',
                                }}
                              >
                                Duplicar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEvent(ev.id)}
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  border: `1px solid ${palette.dangerBorder}`,
                                  backgroundColor: palette.dangerBg,
                                  color: palette.dangerText,
                                  cursor: 'pointer',
                                }}
                              >
                                Eliminar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {canManageEvents && selectedGroupId && (
                  <form
                    onSubmit={handleCreateEvent}
                    style={{
                      paddingTop: '14px',
                      borderTop: `1px solid ${palette.borderColor}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 700, color: palette.textMuted }}>Creación rápida</div>
                    <input
                      placeholder="Ej. Domingo"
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
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <input
                        type="time"
                        value={newEventTime}
                        onChange={(e) => setNewEventTime(e.target.value)}
                        style={palette.inputStyle}
                      />
                      <input
                        placeholder="Lugar"
                        value={newEventLocation}
                        onChange={(e) => setNewEventLocation(e.target.value)}
                        style={palette.inputStyle}
                      />
                    </div>
                    <button
                      type="submit"
                      style={{
                        backgroundColor: palette.primaryCtaBg,
                        color: '#ffffff',
                        border: 'none',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontWeight: 700,
                        fontSize: '13px',
                      }}
                    >
                      + Crear evento
                    </button>
                  </form>
                )}
              </aside>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
                {activeEvent ? (
                  <>
                    {/* Hero banner unificado del evento */}
                    <section
                      style={{
                        backgroundColor: palette.heroBannerBg,
                        border: `1px solid ${palette.heroBannerBorder}`,
                        borderRadius: '18px',
                        padding: '22px 24px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'flex-end',
                        gap: '16px',
                        backgroundImage: activeEventMeta.coverUrl
                          ? `linear-gradient(to top, rgba(9,13,22,0.75), rgba(9,13,22,0.25)), url(${activeEventMeta.coverUrl})`
                          : undefined,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        color: activeEventMeta.coverUrl ? '#ffffff' : palette.textPrimary,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
                          <select
                            value={activeEventMeta.status}
                            onChange={(e) => updateActiveEventMeta({ status: e.target.value as EventStatus })}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '999px',
                              fontSize: '12px',
                              fontWeight: 700,
                              backgroundColor: palette.cardStyle.backgroundColor as string,
                              color: palette.textPrimary,
                              border: `1px solid ${palette.borderColor}`,
                            }}
                          >
                            <option value="programado">Programado</option>
                            <option value="en_vivo">En vivo</option>
                            <option value="finalizado">Finalizado</option>
                          </select>

                          {activeEventMeta.isDraft && (
                            <span
                              style={{
                                padding: '4px 10px',
                                borderRadius: '999px',
                                fontSize: '12px',
                                fontWeight: 700,
                                backgroundColor: palette.keyBadgeBg,
                                color: palette.keyBadgeText,
                              }}
                            >
                              Borrador
                            </span>
                          )}

                          {canManageEvents && (
                            <button
                              type="button"
                              onClick={() => (editingEvent ? setEditingEvent(false) : startEditingActiveEvent())}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '999px',
                                fontSize: '12px',
                                fontWeight: 700,
                                backgroundColor: palette.cardStyle.backgroundColor as string,
                                color: palette.textPrimary,
                                border: `1px solid ${palette.borderColor}`,
                                cursor: 'pointer',
                              }}
                            >
                              {editingEvent ? 'Cancelar edición' : 'Editar evento'}
                            </button>
                          )}
                        </div>

                        <h1 style={{ margin: '0 0 12px', fontSize: '30px', fontWeight: 800, overflowWrap: 'anywhere' }}>
                          {activeEvent.name}
                        </h1>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          <span style={{ backgroundColor: palette.cardStyle.backgroundColor as string, color: palette.textPrimary, padding: '6px 12px', borderRadius: '999px', fontSize: '13px', fontWeight: 600 }}>
                            {activeEvent.event_date ? activeEvent.event_date.slice(0, 10) : 'Sin fecha'}
                          </span>
                          <span style={{ backgroundColor: palette.cardStyle.backgroundColor as string, color: palette.textPrimary, padding: '6px 12px', borderRadius: '999px', fontSize: '13px', fontWeight: 600 }}>
                            {activeEventMeta.time}
                          </span>
                          <span style={{ backgroundColor: palette.cardStyle.backgroundColor as string, color: palette.textPrimary, padding: '6px 12px', borderRadius: '999px', fontSize: '13px', fontWeight: 600 }}>
                            {activeEventMeta.location}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => setPdfModalOpen(true)}
                          style={{
                            backgroundColor: palette.cardStyle.backgroundColor as string,
                            color: palette.textPrimary,
                            border: `1px solid ${palette.borderColor}`,
                            padding: '10px 14px',
                            borderRadius: '10px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Descargar PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventSubView((v) => (v === 'setlist' ? 'overview' : 'setlist'))}
                          style={{
                            backgroundColor: palette.cardStyle.backgroundColor as string,
                            color: palette.textPrimary,
                            border: `1px solid ${palette.borderColor}`,
                            padding: '10px 16px',
                            borderRadius: '10px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {eventSubView === 'setlist' ? 'Volver al evento' : 'Ver setlist →'}
                        </button>
                        <button
                          type="button"
                          onClick={openStageMode}
                          style={{
                            backgroundColor: palette.primaryCtaBg,
                            color: '#ffffff',
                            border: 'none',
                            padding: '10px 18px',
                            borderRadius: '10px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          Iniciar evento
                        </button>
                      </div>
                    </section>

                    {editingEvent && canManageEvents && (
                      <form
                        onSubmit={handleSaveEventEdit}
                        style={{
                          ...palette.cardStyle,
                          padding: '18px',
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                          gap: '10px',
                          alignItems: 'end',
                        }}
                      >
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Nombre</label>
                          <input value={editEventName} onChange={(e) => setEditEventName(e.target.value)} required style={palette.inputStyle} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Fecha</label>
                          <input type="date" value={editEventDate} onChange={(e) => setEditEventDate(e.target.value)} style={palette.inputStyle} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Hora</label>
                          <input type="time" value={editEventTime} onChange={(e) => setEditEventTime(e.target.value)} style={palette.inputStyle} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Lugar</label>
                          <input value={editEventLocation} onChange={(e) => setEditEventLocation(e.target.value)} style={palette.inputStyle} />
                        </div>
                        <button
                          type="submit"
                          style={{
                            backgroundColor: '#16a34a',
                            color: '#ffffff',
                            border: 'none',
                            padding: '10px 14px',
                            borderRadius: '10px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Guardar cambios
                        </button>
                      </form>
                    )}

                    {eventSubView === 'overview' ? (
                      <div className="cs-event-overview-grid">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
                          {/* Setlist + empty state con CTA claro */}
                          <section style={{ ...palette.cardStyle, padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Setlist</h2>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 800,
                                    padding: '2px 9px',
                                    borderRadius: '999px',
                                    backgroundColor: palette.subtleSurface,
                                    border: `1px solid ${palette.borderColor}`,
                                    color: palette.textSecondary,
                                  }}
                                >
                                  {items.length}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEventSubView('setlist')}
                                style={{
                                  backgroundColor: 'transparent',
                                  color: palette.primaryCtaBg,
                                  border: 'none',
                                  fontWeight: 700,
                                  fontSize: '13px',
                                  cursor: 'pointer',
                                }}
                              >
                                Abrir visor ChordPro →
                              </button>
                            </div>

                            {items.length === 0 ? (
                              <div
                                style={{
                                  borderRadius: '14px',
                                  border: `1px dashed ${palette.borderColor}`,
                                  backgroundColor: palette.subtleSurface,
                                  padding: '24px 18px',
                                  textAlign: 'center',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  gap: '8px',
                                }}
                              >
                                <div style={{ fontSize: '15px', fontWeight: 800 }}>
                                  Todavía no hay nada en el setlist
                                </div>
                                <p style={{ margin: 0, maxWidth: '420px', fontSize: '13px', color: palette.textSecondary }}>
                                  Arma el orden del evento: canciones de tu biblioteca y momentos como la bienvenida, el sermón o la ofrenda.
                                </p>
                                {canManageEvents && (
                                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '6px' }}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShowAddSongQuickBar(true);
                                        window.setTimeout(() => addSongSelectRef.current?.focus(), 0);
                                      }}
                                      style={{
                                        backgroundColor: palette.primaryCtaBg,
                                        color: '#ffffff',
                                        border: 'none',
                                        padding: '9px 14px',
                                        borderRadius: '10px',
                                        fontSize: '13px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      + Añadir canciones
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleAddMomentToSetlist()}
                                      style={{
                                        backgroundColor: palette.secondaryBtnBg,
                                        color: palette.textPrimary,
                                        border: `1px solid ${palette.secondaryBtnBorder}`,
                                        padding: '9px 14px',
                                        borderRadius: '10px',
                                        fontSize: '13px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      + Añadir momento
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {items.map((item, idx) => (
                                  <div
                                    key={item.item_id}
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      gap: '10px',
                                      padding: '11px 14px',
                                      borderRadius: '12px',
                                      border: `1px solid ${palette.borderColor}`,
                                      backgroundColor: palette.subtleSurface,
                                      flexWrap: 'wrap',
                                    }}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedIndex(idx);
                                        setLiveKeyOverride(null);
                                        setEventSubView('setlist');
                                      }}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        padding: 0,
                                        color: palette.textPrimary,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        flex: 1,
                                        minWidth: '160px',
                                      }}
                                    >
                                      <div style={{ fontWeight: 700, fontSize: '14px' }}>
                                        {item.position}. {item.title}
                                      </div>
                                      <div style={{ fontSize: '12px', color: palette.textSecondary }}>
                                        {item.artist ?? 'Artista no especificado'}
                                      </div>
                                    </button>

                                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                      <span className="mono" style={{ padding: '4px 8px', borderRadius: '7px', backgroundColor: palette.keyBadgeBg, color: palette.keyBadgeText, fontWeight: 800, fontSize: '12px' }}>
                                        {item.effective_key}
                                      </span>
                                      {item.effective_bpm && (
                                        <span className="mono" style={{ padding: '4px 8px', borderRadius: '7px', backgroundColor: palette.codeBg, color: palette.codeText, fontWeight: 700, fontSize: '12px' }}>
                                          {item.effective_bpm} BPM
                                        </span>
                                      )}
                                      {canManageEvents && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => handleReorderItem(idx, -1)}
                                            title="Subir"
                                            style={{ padding: '4px 7px', borderRadius: '6px', border: `1px solid ${palette.secondaryBtnBorder}`, backgroundColor: palette.secondaryBtnBg, color: palette.textPrimary, cursor: idx === 0 ? 'not-allowed' : 'pointer', fontSize: '12px' }}
                                          >
                                            ↑
                                          </button>
                                          <button
                                            type="button"
                                            disabled={idx === items.length - 1}
                                            onClick={() => handleReorderItem(idx, 1)}
                                            title="Bajar"
                                            style={{ padding: '4px 7px', borderRadius: '6px', border: `1px solid ${palette.secondaryBtnBorder}`, backgroundColor: palette.secondaryBtnBg, color: palette.textPrimary, cursor: idx === items.length - 1 ? 'not-allowed' : 'pointer', fontSize: '12px' }}
                                          >
                                            ↓
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveItemFromEvent(item.item_id)}
                                            title="Quitar del evento"
                                            style={{ padding: '4px 8px', borderRadius: '6px', border: `1px solid ${palette.dangerBorder}`, backgroundColor: palette.dangerBg, color: palette.dangerText, cursor: 'pointer', fontSize: '12px', fontWeight: 700 }}
                                          >
                                            Quitar
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {canManageEvents && selectedSetlistId && (items.length > 0 || showAddSongQuickBar) && (
                              <form
                                onSubmit={handleAddSongToSetlist}
                                style={{
                                  marginTop: '2px',
                                  paddingTop: '14px',
                                  borderTop: `1px solid ${palette.borderColor}`,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '8px',
                                }}
                              >
                                <div style={{ fontSize: '12px', fontWeight: 700, color: palette.textMuted }}>
                                  Añadir canción al setlist del evento
                                </div>
                                <select
                                  ref={addSongSelectRef}
                                  value={songToAddId}
                                  onChange={(e) => setSongToAddId(e.target.value)}
                                  style={palette.inputStyle}
                                  disabled={songs.length === 0}
                                >
                                  {songs.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.title} (Orig: {s.original_key})
                                    </option>
                                  ))}
                                </select>
                                <div className="cs-inline-form-4">
                                  <input placeholder="Tono" value={targetKeyInput} onChange={(e) => setTargetKeyInput(e.target.value)} style={palette.inputStyle} />
                                  <input type="number" placeholder="BPM" value={bpmOverrideInput} onChange={(e) => setBpmOverrideInput(e.target.value)} style={palette.inputStyle} />
                                  <input placeholder="Cue director" value={cuesInput} onChange={(e) => setCuesInput(e.target.value)} style={palette.inputStyle} />
                                  <button
                                    type="submit"
                                    disabled={songs.length === 0}
                                    style={{
                                      backgroundColor: '#4f46e5',
                                      color: '#ffffff',
                                      border: 'none',
                                      padding: '0 14px',
                                      borderRadius: '10px',
                                      fontWeight: 700,
                                      cursor: songs.length === 0 ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    Añadir
                                  </button>
                                </div>
                              </form>
                            )}
                          </section>

                          {/* Participantes por rol */}
                          <section style={{ ...palette.cardStyle, padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Participantes</h2>
                              <button
                                type="button"
                                onClick={() => setActiveNav('grupos')}
                                style={{
                                  backgroundColor: 'transparent',
                                  border: 'none',
                                  color: palette.textSecondary,
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Ver equipo ›
                              </button>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                              {participantSlots.map((slot) => {
  const assigned = slot.userId
    ? members.find((m) => m.user_id === slot.userId) ?? null
    : null;
  const isAssigning = assigningSlotId === slot.id;
  const assignedCount = slot.userIds?.length ?? 0;
  const assignedLabel =
    assignedCount > 1
      ? `Todos (${assignedCount})`
      : assigned
        ? assigned.name
        : 'Nadie aún';

                                return (
                                  <div
                                    key={slot.id}
                                    style={{
                                      borderRadius: '12px',
                                      border: `1px solid ${palette.borderColor}`,
                                      backgroundColor: palette.subtleSurface,
                                      padding: '14px',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '8px',
                                    }}
                                  >
                                    <div>
                                      <div style={{ fontSize: '14px', fontWeight: 800 }}>{slot.section}</div>
                                      <div style={{ fontSize: '12px', color: palette.textSecondary }}>
                                        {assignedLabel}
                                      </div>
                                    </div>

                                    {isAssigning && canManageEvents ? (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
    <select
      value={slot.userId ?? ''}
      onChange={(e) => handleAssignParticipantSlot(slot.id, e.target.value || null)}
      style={{ ...palette.inputStyle, padding: '7px 9px', fontSize: '12px' }}
    >
      <option value="">Sin asignar</option>
      {members.map((m) => (
        <option key={m.user_id} value={m.user_id}>
          {m.name}
        </option>
      ))}
    </select>

    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
      {members.length > 0 && (
        <button
          type="button"
          onClick={() => handleAssignAllToSlot(slot.id)}
          style={{
            background: 'transparent',
            border: 'none',
            color: palette.primaryCtaBg,
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
            padding: 0,
          }}
        >
          Asignar a todos ({members.length})
        </button>
      )}
      <button
        type="button"
        onClick={() => setAssigningSlotId(null)}
        style={{
          background: 'transparent',
          border: 'none',
          color: palette.textSecondary,
          fontSize: '11px',
          fontWeight: 700,
          cursor: 'pointer',
          padding: 0,
        }}
      >
        Cancelar
      </button>
    </div>
  </div>
) : (
                                      canManageEvents && (
                                        <button
                                          type="button"
                                          onClick={() => setAssigningSlotId(slot.id)}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            background: 'transparent',
                                            border: 'none',
                                            padding: 0,
                                            color: palette.primaryCtaBg,
                                            fontSize: '13px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                          }}
                                        >
                                          <span
                                            style={{
                                              width: '22px',
                                              height: '22px',
                                              borderRadius: '999px',
                                              border: `1.5px dashed ${palette.borderColor}`,
                                              display: 'grid',
                                              placeItems: 'center',
                                              fontSize: '11px',
                                              color: palette.textSecondary,
                                            }}
                                          >
                                            +
                                          </span>
                                          <span>{assigned ? 'Cambiar asignación' : 'Asignar a alguien'}</span>
                                        </button>
                                      )
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          <section style={{ ...palette.cardStyle, padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>Recordatorios</h3>
                            {activeEventMeta.reminders.length === 0 ? (
                              <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                                Aún no hay recordatorios.
                              </p>
                            ) : (
                              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {activeEventMeta.reminders.map((r, i) => (
                                  <li key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                    <span>{r}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateActiveEventMeta({
                                          reminders: activeEventMeta.reminders.filter((_, idx) => idx !== i),
                                        })
                                      }
                                      style={{ border: 'none', background: 'transparent', color: palette.textSecondary, cursor: 'pointer', fontWeight: 700 }}
                                    >
                                      ×
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <input
                                placeholder="Nuevo recordatorio..."
                                value={newReminderText}
                                onChange={(e) => setNewReminderText(e.target.value)}
                                style={{ ...palette.inputStyle, padding: '8px 10px', fontSize: '13px' }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newReminderText.trim()) return;
                                  updateActiveEventMeta({ reminders: [...activeEventMeta.reminders, newReminderText.trim()] });
                                  setNewReminderText('');
                                }}
                                style={{ backgroundColor: palette.secondaryBtnBg, color: palette.textPrimary, border: `1px solid ${palette.secondaryBtnBorder}`, borderRadius: '8px', padding: '0 12px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                +
                              </button>
                            </div>
                          </section>

                          <section style={{ ...palette.cardStyle, padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>Ensayos</h3>
                            {activeEventMeta.rehearsals.length === 0 ? (
                              <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                                Aún no hay ensayos programados.
                              </p>
                            ) : (
                              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {activeEventMeta.rehearsals.map((r, i) => (
                                  <li key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                    <span>{r}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateActiveEventMeta({
                                          rehearsals: activeEventMeta.rehearsals.filter((_, idx) => idx !== i),
                                        })
                                      }
                                      style={{ border: 'none', background: 'transparent', color: palette.textSecondary, cursor: 'pointer', fontWeight: 700 }}
                                    >
                                      ×
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <input
                                placeholder="Ej. Jueves 19:00..."
                                value={newRehearsalText}
                                onChange={(e) => setNewRehearsalText(e.target.value)}
                                style={{ ...palette.inputStyle, padding: '8px 10px', fontSize: '13px' }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newRehearsalText.trim()) return;
                                  updateActiveEventMeta({ rehearsals: [...activeEventMeta.rehearsals, newRehearsalText.trim()] });
                                  setNewRehearsalText('');
                                }}
                                style={{ backgroundColor: palette.secondaryBtnBg, color: palette.textPrimary, border: `1px solid ${palette.secondaryBtnBorder}`, borderRadius: '8px', padding: '0 12px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                +
                              </button>
                            </div>
                          </section>
                        </div>
                      </div>
                    ) : (
                      <div className="cs-setlist-grid">
                        <section style={{ ...palette.cardStyle, padding: '22px' }}>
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
                                  <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 800 }}>
                                    {activeItem.position}. {activeItem.title}
                                  </h2>
                                  <div style={{ color: palette.textSecondary, fontSize: '13px', marginTop: '4px' }}>
                                    {activeItem.artist ?? 'Artista no especificado'} · Original:{' '}
                                    <strong className="mono">{activeItem.original_key}</strong>
                                    {activeItem.effective_bpm ? ` · ${activeItem.effective_bpm} BPM` : ''}
                                    {` · ${activeItem.time_signature}`}
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  {canManageEvents && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        editingItemId === activeItem.item_id
                                          ? setEditingItemId(null)
                                          : startEditingItem(activeItem)
                                      }
                                      style={{
                                        padding: '7px 11px',
                                        borderRadius: '8px',
                                        border: `1px solid ${palette.secondaryBtnBorder}`,
                                        backgroundColor: palette.secondaryBtnBg,
                                        color: palette.textPrimary,
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      {editingItemId === activeItem.item_id ? 'Cancelar' : 'Editar ítem'}
                                    </button>
                                  )}
                                  {selectedGroupId &&
                                    activeSongRecord &&
                                    canSubmitSongToLibrary(activeSongRecord) && (
                                      <button
                                        type="button"
                                        onClick={() => setSongToSubmitToLibrary(activeSongRecord)}
                                        style={{
                                          padding: '7px 11px',
                                          borderRadius: '8px',
                                          border: `1px solid ${palette.pillBorder}`,
                                          backgroundColor: palette.pillBg,
                                          color: palette.pillText,
                                          fontSize: '12px',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        Aportar a biblioteca
                                      </button>
                                    )}
                                  <span style={{ fontSize: '12px', color: palette.textSecondary, fontWeight: 600 }}>Tono en vivo:</span>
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

                              {editingItemId === activeItem.item_id && canManageEvents && (
                                <div
                                  className="cs-inline-form-4"
                                  style={{
                                    padding: '12px',
                                    borderRadius: '12px',
                                    backgroundColor: palette.subtleSurface,
                                    border: `1px solid ${palette.borderColor}`,
                                    marginBottom: '16px',
                                  }}
                                >
                                  <input value={editItemKey} onChange={(e) => setEditItemKey(e.target.value)} placeholder="Tono" style={palette.inputStyle} />
                                  <input type="number" value={editItemBpm} onChange={(e) => setEditItemBpm(e.target.value)} placeholder="BPM" style={palette.inputStyle} />
                                  <input value={editItemCues} onChange={(e) => setEditItemCues(e.target.value)} placeholder="Cue del director" style={palette.inputStyle} />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveItemEdit(activeItem.item_id)}
                                    style={{ backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '9px', padding: '0 14px', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    Guardar
                                  </button>
                                </div>
                              )}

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
                                chordColor={activeChordColor}
                              />
                            </>
                          ) : (
                            <div style={{ padding: '36px 12px', textAlign: 'center', color: palette.textSecondary }}>
                              Añade canciones al setlist de este evento para ver su partitura.
                            </div>
                          )}
                        </section>

                        <aside style={{ ...palette.cardStyle, padding: '18px' }}>
                          <h3 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>Orden del setlist</h3>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {items.map((item, idx) => {
                              const isCurrent = idx === selectedIndex;
                              return (
                                <div
                                  key={item.item_id}
                                  style={{
                                    padding: '10px 12px',
                                    borderRadius: '10px',
                                    border: isCurrent ? '1.5px solid #d97706' : `1px solid ${palette.borderColor}`,
                                    backgroundColor: isCurrent ? palette.activeItemBg : palette.subtleSurface,
                                    color: palette.textPrimary,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '6px',
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLiveKeyOverride(null);
                                      setSelectedIndex(idx);
                                    }}
                                    style={{
                                      textAlign: 'left',
                                      background: 'transparent',
                                      border: 'none',
                                      padding: 0,
                                      color: 'inherit',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                                      <strong style={{ fontSize: '13px' }}>{item.position}. {item.title}</strong>
                                      <span className="mono" style={{ color: palette.keyBadgeText, fontWeight: 800 }}>{item.effective_key}</span>
                                    </div>
                                    <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '3px' }}>
                                      {item.effective_bpm ? `${item.effective_bpm} BPM` : 'BPM libre'}
                                    </div>
                                  </button>

                                  {canManageEvents && (
                                    <div style={{ display: 'flex', gap: '6px' }}>
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => handleReorderItem(idx, -1)}
                                        style={{ fontSize: '11px', padding: '3px 7px', borderRadius: '6px', border: `1px solid ${palette.secondaryBtnBorder}`, backgroundColor: palette.secondaryBtnBg, color: palette.textPrimary, cursor: idx === 0 ? 'not-allowed' : 'pointer' }}
                                      >
                                        ↑
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === items.length - 1}
                                        onClick={() => handleReorderItem(idx, 1)}
                                        style={{ fontSize: '11px', padding: '3px 7px', borderRadius: '6px', border: `1px solid ${palette.secondaryBtnBorder}`, backgroundColor: palette.secondaryBtnBg, color: palette.textPrimary, cursor: idx === items.length - 1 ? 'not-allowed' : 'pointer' }}
                                      >
                                        ↓
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveItemFromEvent(item.item_id)}
                                        style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '6px', border: `1px solid ${palette.dangerBorder}`, backgroundColor: palette.dangerBg, color: palette.dangerText, cursor: 'pointer', fontWeight: 700 }}
                                      >
                                        Quitar
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </aside>
                      </div>
                    )}
                  </>
                ) : (
                  <section style={{ ...palette.cardStyle, padding: '32px', textAlign: 'center', color: palette.textSecondary }}>
                    Crea o selecciona un evento en la columna izquierda.
                  </section>
                )}
              </div>
            </div>
          )}

          {/* SECCIÓN: CANCIONES Y BIBLIOTECA */}
          {activeNav === 'canciones' && (
            <div
              onClick={() => openSongMenuId && setOpenSongMenuId(null)}
              style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
            >
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => setSongsSubTab('repertorio')}
                    style={{
                      backgroundColor: songsSubTab === 'repertorio' ? palette.pillBg : palette.secondaryBtnBg,
                      color: songsSubTab === 'repertorio' ? palette.pillText : palette.textPrimary,
                      border: `1px solid ${songsSubTab === 'repertorio' ? palette.pillBorder : palette.secondaryBtnBorder}`,
                      padding: '9px 14px',
                      borderRadius: '9px',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Repertorio
                  </button>

                  {isReviewer && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewSongForm(false);
                        setRawChordProModalOpen(false);
                        setSongsSubTab('pending');
                      }}
                      style={{
                        backgroundColor: songsSubTab === 'pending' ? palette.pillBg : palette.secondaryBtnBg,
                        color: songsSubTab === 'pending' ? palette.pillText : palette.textPrimary,
                        border: `1px solid ${songsSubTab === 'pending' ? palette.pillBorder : palette.secondaryBtnBorder}`,
                        padding: '9px 14px',
                        borderRadius: '9px',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      Pendientes de revisión
                    </button>
                  )}

                  {selectedGroupId && (
                    <LibraryModal
                      key={`${selectedGroupId}-${libraryRefreshKey}`}
                      groupId={selectedGroupId}
                      isDirector={canManageSongs}
                      setlists={setlists.map((sl) => ({ id: sl.id, name: sl.name, service_date: sl.event_date }))}
                      activeSetlistId={selectedSetlistId || null}
                      theme={resolvedTheme}
                      onAdopted={async ({ addedToSetlist }) => {
                        setStatusMessage(
                          addedToSetlist ? 'Canción copiada al grupo y agregada al evento' : 'Canción copiada al repertorio del grupo'
                        );
                        await loadGroupContent(selectedGroupId, selectedSetlistId || undefined, selectedSetlistId || undefined);
                      }}
                    />
                  )}
                  {songsSubTab === 'repertorio' && showNewSongForm && (
                    <button
                      type="button"
                      onClick={() => {
                        resetSongForm();
                        setShowNewSongForm(false);
                        setRawChordProModalOpen(false);
                      }}
                      style={{
                        backgroundColor: palette.secondaryBtnBg,
                        color: palette.textPrimary,
                        border: `1px solid ${palette.secondaryBtnBorder}`,
                        padding: '9px 14px',
                        borderRadius: '9px',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      Cerrar editor
                    </button>
                  )}
                </div>

                {songsSubTab === 'repertorio' && canManageSongs && (
                  <NewSongSplitButton
                    disabled={!selectedGroupId}
                    isDark={palette.isDark}
                    onAddManual={() => {
                      resetSongForm();
                      setShowNewSongForm(true);
                    }}
                    onImportChordProFile={handleImportChordProFile}
                    onImportPdfFile={handleImportPdfFile}
                    onNotifyUnavailable={(msg) => setStatusMessage(msg)}
                  />
                )}
              </div>

              {isReviewer && songsSubTab === 'pending' ? (
                <section style={{ ...palette.cardStyle, padding: '20px' }}>
                  <LibraryReviewQueue
                    onApproved={async () => {
                      setLibraryRefreshKey((k) => k + 1);
                      setStatusMessage('Canción aprobada y publicada en Biblioteca Global');
                      if (selectedGroupId) {
                        await loadGroupContent(selectedGroupId, selectedSetlistId || undefined, selectedSetlistId || undefined);
                      }
                    }}
                  />
                </section>
              ) : (
                <>
                  {canManageSongs && showNewSongForm && (
                    <section
                      style={{
                        ...palette.cardStyle,
                        padding: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setNewChordPro(
                              draftSections.length > 0
                                ? sectionsToLegacyChordPro(draftSections)
                                : newChordPro
                            );
                            setRawChordProModalOpen(true);
                          }}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '8px',
                            border: `1px solid ${palette.secondaryBtnBorder}`,
                            backgroundColor: palette.secondaryBtnBg,
                            color: palette.textMuted,
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Ver / Pegar ChordPro
                        </button>

                        {editingSongId && canSyncGlobal && (
                          <label
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontSize: '13px',
                              fontWeight: 600,
                              color: palette.textMuted,
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={syncToGlobalLibrary}
                              onChange={(e) => setSyncToGlobalLibrary(e.target.checked)}
                            />
                            Actualizar también en Biblioteca Global
                          </label>
                        )}
                      </div>

                      {editingCueStageSong && (
                        <SongSectionEditor
                          song={editingCueStageSong}
                          theme={resolvedTheme}
                          syncToken={editorSyncToken}
                          onChange={(next) => {
                            setNewTitle(next.title);
                            setNewArtist(next.artist ?? '');
                            if (next.key) setNewOriginalKey(next.key);
                            setNewBpm(next.tempo ? String(next.tempo) : '');
                            setDraftSections(next.sections);
                            if (next.legacyChordPro !== undefined) {
                              setNewChordPro(next.legacyChordPro);
                            }
                            setEditingSongRecord((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    title: next.title,
                                    artist: next.artist ?? null,
                                    original_key: next.key ?? prev.original_key,
                                    bpm: typeof next.tempo === 'number' ? next.tempo : null,
                                    sections_json: next.sections,
                                    content_chordpro: next.legacyChordPro ?? prev.content_chordpro,
                                  }
                                : null
                            );
                          }}
                          onSave={(next) => {
                            void handleSaveSectionEditorSong(next);
                          }}
                          onCancel={() => {
                            resetSongForm();
                            setShowNewSongForm(false);
                            setRawChordProModalOpen(false);
                          }}
                        />
                      )}
                    </section>
                  )}

                  <section style={{ ...palette.cardStyle, padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                      <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
                        Repertorio ({filteredSongs.length}
                        {filteredSongs.length !== songs.length ? ` / ${songs.length}` : ''})
                      </h2>

                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => setOnlyFavorites((v) => !v)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: `1px solid ${onlyFavorites ? '#4f46e5' : palette.secondaryBtnBorder}`,
                            backgroundColor: onlyFavorites ? palette.pillBg : palette.secondaryBtnBg,
                            color: onlyFavorites ? palette.pillText : palette.textPrimary,
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {onlyFavorites ? '♥ Guardadas' : '♡ Guardadas'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSongViewMode('table')}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: `1px solid ${songViewMode === 'table' ? '#2563eb' : palette.secondaryBtnBorder}`,
                            backgroundColor: songViewMode === 'table' ? palette.activeSetlistBg : palette.secondaryBtnBg,
                            color: palette.textPrimary,
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Tabla
                        </button>
                        <button
                          type="button"
                          onClick={() => setSongViewMode('cards')}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: `1px solid ${songViewMode === 'cards' ? '#2563eb' : palette.secondaryBtnBorder}`,
                            backgroundColor: songViewMode === 'cards' ? palette.activeSetlistBg : palette.secondaryBtnBg,
                            color: palette.textPrimary,
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Tarjetas
                        </button>
                      </div>
                    </div>

                    <div className="cs-songs-filter-grid">
                      <input
                        placeholder="Buscar por título, artista o letra..."
                        value={songSearch}
                        onChange={(e) => setSongSearch(e.target.value)}
                        style={palette.inputStyle}
                      />
                      <select value={songKeyFilter} onChange={(e) => setSongKeyFilter(e.target.value)} style={palette.inputStyle}>
                        <option value="ALL">Tono: Todos</option>
                        {MUSICAL_KEYS.map((k) => (
                          <option key={k} value={k}>{k}</option>
                        ))}
                      </select>
                      <select
                        value={songSort}
                        onChange={(e) => setSongSort(e.target.value as 'title_asc' | 'bpm_asc' | 'bpm_desc')}
                        style={palette.inputStyle}
                      >
                        <option value="title_asc">Orden: A–Z</option>
                        <option value="bpm_asc">Tempo: menor a mayor</option>
                        <option value="bpm_desc">Tempo: mayor a menor</option>
                      </select>
                    </div>

                    {filteredSongs.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                        No hay canciones que coincidan con el filtro.
                      </p>
                    ) : songViewMode === 'table' ? (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                          <thead>
                            <tr style={{ borderBottom: `1px solid ${palette.borderColor}`, color: palette.textSecondary, textAlign: 'left' }}>
                              <th style={{ padding: '10px 8px' }}>Título</th>
                              <th style={{ padding: '10px 8px' }}>Artista</th>
                              <th style={{ padding: '10px 8px' }}>Tono</th>
                              <th style={{ padding: '10px 8px' }}>BPM</th>
                              <th style={{ padding: '10px 8px' }}>Evento</th>
                              <th style={{ padding: '10px 8px', textAlign: 'right' }}></th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredSongs.map((s) => {
                              const isFav = favoriteSongIds.includes(s.id);
                              const inEvent = usedSongIdsInActiveEvent.has(s.id);
                              const menuOpen = openSongMenuId === s.id;
                              const canShowMenu = canManageSongs || canSubmitSongToLibrary(s);
                              return (
                                <tr key={s.id} style={{ borderBottom: `1px solid ${palette.borderColor}` }}>
                                  <td style={{ padding: '11px 8px', fontWeight: 700 }}>{s.title}</td>
                                  <td style={{ padding: '11px 8px', color: palette.textSecondary }}>{s.artist ?? '—'}</td>
                                  <td style={{ padding: '11px 8px' }}>
                                    <span className="mono" style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: palette.keyBadgeBg, color: palette.keyBadgeText, fontWeight: 800, fontSize: '12px' }}>
                                      {s.original_key}
                                    </span>
                                  </td>
                                  <td className="mono" style={{ padding: '11px 8px' }}>{s.bpm ?? '—'}</td>
                                  <td style={{ padding: '11px 8px', color: palette.textSecondary }}>
                                    {inEvent ? 'En setlist' : 'Disponible'}
                                  </td>
                                  <td style={{ padding: '11px 8px', textAlign: 'right', position: 'relative' }}>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                      <button
                                        type="button"
                                        onClick={() => void toggleFavoriteSong(s.id)}
                                        aria-label={isFav ? 'Quitar de guardadas' : 'Guardar canción'}
                                        style={{
                                          border: 'none',
                                          background: 'transparent',
                                          color: isFav ? '#e11d48' : palette.textSecondary,
                                          cursor: 'pointer',
                                          fontSize: '16px',
                                          padding: '4px 6px',
                                        }}
                                      >
                                        {isFav ? '♥' : '♡'}
                                      </button>

                                      {canShowMenu && (
                                        <button
                                          type="button"
                                          aria-label="Más acciones"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setOpenSongMenuId(menuOpen ? null : s.id);
                                          }}
                                          style={{
                                            border: 'none',
                                            background: 'transparent',
                                            color: palette.textSecondary,
                                            cursor: 'pointer',
                                            fontSize: '16px',
                                            fontWeight: 800,
                                            padding: '4px 8px',
                                            borderRadius: '6px',
                                          }}
                                        >
                                          ···
                                        </button>
                                      )}
                                    </div>

                                    {menuOpen && canShowMenu && (
                                      <div
                                        role="menu"
                                        onClick={(e) => e.stopPropagation()}
                                        style={{
                                          position: 'absolute',
                                          right: '8px',
                                          top: '42px',
                                          minWidth: '175px',
                                          maxWidth: 'calc(100vw - 32px)',
                                          backgroundColor: palette.cardStyle.backgroundColor as string,
                                          border: `1px solid ${palette.borderColor}`,
                                          borderRadius: '10px',
                                          boxShadow: '0 10px 26px rgba(15, 23, 42, 0.16)',
                                          padding: '4px 0',
                                          zIndex: 50,
                                          textAlign: 'left',
                                        }}
                                      >
                                        {canManageSongs && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenSongMenuId(null);
                                              startEditingSong(s);
                                            }}
                                            style={{ width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', color: palette.textPrimary, fontSize: '13px', textAlign: 'left', cursor: 'pointer' }}
                                          >
                                            Editar
                                          </button>
                                        )}
                                        {canSubmitSongToLibrary(s) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenSongMenuId(null);
                                              setSongToSubmitToLibrary(s);
                                            }}
                                            style={{ width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', color: palette.linkColor, fontSize: '13px', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}
                                          >
                                            Aportar a biblioteca
                                          </button>
                                        )}
                                        {hasGroupPermission(effectiveRole, 'delete_song') && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenSongMenuId(null);
                                              void handleDeleteSong(s.id, s.title);
                                            }}
                                            style={{ width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', color: palette.dangerText, fontSize: '13px', textAlign: 'left', cursor: 'pointer' }}
                                          >
                                            Eliminar
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '10px' }}>
                        {filteredSongs.map((s) => {
                          const isFav = favoriteSongIds.includes(s.id);
                          const menuOpen = openSongMenuId === s.id;
                          const canShowMenu = canManageSongs || canSubmitSongToLibrary(s);
                          return (
                            <div
                              key={s.id}
                              style={{
                                position: 'relative',
                                padding: '13px 14px',
                                borderRadius: '12px',
                                border: `1px solid ${palette.borderColor}`,
                                backgroundColor: palette.subtleSurface,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                gap: '8px',
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 700, fontSize: '14px' }}>{s.title}</div>
                                <div style={{ fontSize: '12px', color: palette.textSecondary, marginTop: '3px' }}>
                                  {s.artist ?? 'Sin artista'} · {s.original_key} {s.bpm ? `· ${s.bpm} BPM` : ''}
                                </div>
                              </div>

                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                <button
                                  type="button"
                                  onClick={() => void toggleFavoriteSong(s.id)}
                                  style={{ border: 'none', background: 'transparent', color: isFav ? '#e11d48' : palette.textSecondary, cursor: 'pointer', fontSize: '15px', padding: '2px 4px' }}
                                >
                                  {isFav ? '♥' : '♡'}
                                </button>
                                {canShowMenu && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenSongMenuId(menuOpen ? null : s.id);
                                    }}
                                    style={{ border: 'none', background: 'transparent', color: palette.textSecondary, cursor: 'pointer', fontSize: '15px', fontWeight: 800, padding: '2px 6px' }}
                                  >
                                    ···
                                  </button>
                                )}
                              </div>

                              {menuOpen && canShowMenu && (
                                <div
                                  role="menu"
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    position: 'absolute',
                                    right: '10px',
                                    top: '40px',
                                    minWidth: '170px',
                                    maxWidth: 'calc(100vw - 32px)',
                                    backgroundColor: palette.cardStyle.backgroundColor as string,
                                    border: `1px solid ${palette.borderColor}`,
                                    borderRadius: '10px',
                                    boxShadow: '0 10px 26px rgba(15, 23, 42, 0.16)',
                                    padding: '4px 0',
                                    zIndex: 50,
                                  }}
                                >
                                  {canManageSongs && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenSongMenuId(null);
                                        startEditingSong(s);
                                      }}
                                      style={{ width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', color: palette.textPrimary, fontSize: '13px', textAlign: 'left', cursor: 'pointer' }}
                                    >
                                      Editar
                                    </button>
                                  )}
                                  {canSubmitSongToLibrary(s) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenSongMenuId(null);
                                        setSongToSubmitToLibrary(s);
                                      }}
                                      style={{ width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', color: palette.linkColor, fontSize: '13px', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}
                                    >
                                      Aportar a biblioteca
                                    </button>
                                  )}
                                  {hasGroupPermission(effectiveRole, 'delete_song') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenSongMenuId(null);
                                        void handleDeleteSong(s.id, s.title);
                                      }}
                                      style={{ width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', color: palette.dangerText, fontSize: '13px', textAlign: 'left', cursor: 'pointer' }}
                                    >
                                      Eliminar
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          )}

          {/* SECCIÓN: GRUPOS, ROLES Y TARJETAS DE MIEMBROS */}
          {activeNav === 'grupos' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <section
                style={{
                  ...palette.cardStyle,
                  padding: '20px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '20px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <form onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>Crear nuevo grupo (serás Propietario)</div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input placeholder="Nombre del grupo o banda" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} style={{ ...palette.inputStyle, flex: 1 }} />
                      <button type="submit" style={{ backgroundColor: '#d97706', color: '#ffffff', border: 'none', padding: '9px 14px', borderRadius: '8px', fontWeight: 800, cursor: 'pointer' }}>
                        Crear
                      </button>
                    </div>
                  </form>

                  {canManageGroup && activeGroup && (
                    <form onSubmit={handleRenameGroup} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontSize: '13px', fontWeight: 700 }}>Renombrar grupo o rotar código</div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <input value={renameGroupName} onChange={(e) => setRenameGroupName(e.target.value)} style={{ ...palette.inputStyle, flex: 1 }} />
                        <button type="submit" style={{ backgroundColor: '#4f46e5', color: '#ffffff', border: 'none', padding: '9px 12px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}>
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={handleRotateInviteCode}
                          style={{ backgroundColor: palette.secondaryBtnBg, color: palette.textPrimary, border: `1px solid ${palette.secondaryBtnBorder}`, padding: '9px 12px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Rotar código
                        </button>
                      </div>
                    </form>
                  )}

                  <form onSubmit={handleJoinGroup} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>Unirse a un grupo con código (entras como Miembro)</div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input placeholder="Ej. CUE-A1B2C3" value={joinCodeInput} onChange={(e) => setJoinCodeInput(e.target.value)} style={{ ...palette.inputStyle, flex: 1 }} />
                      <button type="submit" style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '9px 14px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}>
                        Unirme
                      </button>
                    </div>
                  </form>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setRolesModalOpen(true)}
                      style={{
                        backgroundColor: palette.subtleSurface,
                        color: palette.linkColor,
                        border: `1px solid ${palette.borderColor}`,
                        padding: '8px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Ver roles y permisos
                    </button>
                  </div>

                  {groupFeedback && <div style={{ fontSize: '13px', color: palette.statusText, fontWeight: 600 }}>{groupFeedback}</div>}
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      marginBottom: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>
                      Miembros en {activeGroup?.name ?? 'el grupo'} ({filteredMembers.length}/{members.length})
                    </div>
                    {canInviteMembers && selectedGroupId && (
                      <button
                        type="button"
                        onClick={() => setInviteModalOpen(true)}
                        style={{
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          border: 'none',
                          padding: '7px 13px',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        + Invitar
                      </button>
                    )}
                  </div>

                  <input
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Buscar un miembro por nombre, correo, usuario o rol..."
                    style={{ ...palette.inputStyle, marginBottom: '10px', padding: '8px 12px', fontSize: '13px' }}
                  />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {filteredMembers.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '13px', color: palette.textSecondary }}>
                        No hay miembros que coincidan con la búsqueda.
                      </p>
                    ) : (
                      filteredMembers.map((m) => {
                        const memberRole = normalizeGroupRole(m.role);
                        const isSelected = selectedMember?.user_id === m.user_id;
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
                              backgroundColor: isSelected ? palette.activeSetlistBg : palette.subtleSurface,
                              border: isSelected ? '1.5px solid #2563eb' : `1px solid ${palette.borderColor}`,
                              flexWrap: 'wrap',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedMemberId(m.user_id)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                padding: 0,
                                textAlign: 'left',
                                color: palette.textPrimary,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                flex: 1,
                                minWidth: '180px',
                              }}
                            >
                              {m.avatar_url ? (
                                <img
                                  src={m.avatar_url}
                                  alt={m.name}
                                  style={{ width: '34px', height: '34px', borderRadius: '999px', objectFit: 'cover' }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: '34px',
                                    height: '34px',
                                    borderRadius: '999px',
                                    backgroundColor: '#2563eb',
                                    color: '#ffffff',
                                    display: 'grid',
                                    placeItems: 'center',
                                    fontSize: '12px',
                                    fontWeight: 800,
                                    flexShrink: 0,
                                  }}
                                >
                                  {m.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div style={{ fontSize: '13px', fontWeight: 700 }}>{m.name}</div>
                                <div style={{ fontSize: '11px', color: palette.textSecondary }}>
                                  {m.email} · <strong>{ROLE_LABELS[memberRole]}</strong>
                                </div>
                              </div>
                            </button>

                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                              {canAssignAdmin && memberRole !== 'propietario' && (
                                <select
                                  aria-label={`Rol de ${m.name}`}
                                  value={memberRole}
                                  onChange={(e) => handleChangeMemberRole(m.user_id, e.target.value as GroupRole)}
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '7px',
                                    border: `1px solid ${palette.secondaryBtnBorder}`,
                                    backgroundColor: palette.secondaryBtnBg,
                                    color: palette.textPrimary,
                                    fontSize: '12px',
                                    fontWeight: 700,
                                  }}
                                >
                                  <option value="administrador">Administrador</option>
                                  <option value="editor">Editor</option>
                                  <option value="programador">Programador</option>
                                  <option value="miembro">Miembro</option>
                                </select>
                              )}
                              {canRemoveMembers && memberRole !== 'propietario' && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(m.user_id, m.name)}
                                  style={{ padding: '6px 10px', borderRadius: '7px', border: `1px solid ${palette.dangerBorder}`, backgroundColor: palette.dangerBg, color: palette.dangerText, fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                                >
                                  Quitar
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </section>

              {selectedMember && (
                <MemberProfileCard
                  key={selectedMember.user_id}
                  theme={resolvedTheme}
                  member={{
                    ...selectedMember,
                    role: normalizeGroupRole(selectedMember.role),
                  }}
                  profile={{
                    userId: selectedMember.user_id,
                    username: selectedMember.username ?? undefined,
                    phone: selectedMember.phone ?? undefined,
                    avatarUrl: selectedMember.avatar_url ?? undefined,
                  }}
                  blocks={memberBlocks}
                  canEdit={selectedMember.user_id === user.id}
                  onSaveProfile={(next) => {
                    void handleSaveMemberProfile(next);
                  }}
                  onOpenBlockModal={() => {
                    setBlockDefaultDate(toLocalDateIso());
                    setBlockModalOpen(true);
                  }}
                  onDeleteBlock={(blockId) => {
                    void handleDeleteAvailabilityBlock(blockId);
                  }}
                />
              )}
            </div>
          )}
        </div>
      </main>

      {rawChordProModalOpen && (
        <div
          onClick={() => setRawChordProModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
            zIndex: 95,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              ...palette.cardStyle,
              width: '100%',
              maxWidth: '880px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>
                  Ver / Pegar ChordPro (texto plano)
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: palette.textSecondary }}>
                  Edita o pega la canción completa. Al aplicar, se sincroniza con el editor por secciones.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRawChordProModalOpen(false)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: palette.textSecondary,
                  fontSize: '20px',
                  cursor: 'pointer',
                }}
              >
                ×
              </button>
            </div>

            <div style={{ flexShrink: 0 }}>
              <ChordEditorToolbar
                textareaRef={chordTextareaRef}
                value={newChordPro}
                onChange={setNewChordPro}
                originalKey={newOriginalKey}
                theme={resolvedTheme}
              />
            </div>

            <textarea
              ref={chordTextareaRef}
              value={newChordPro}
              onChange={(e) => setNewChordPro(e.target.value)}
              rows={10}
              className="mono"
              style={{
                ...palette.inputStyle,
                flexShrink: 0,
                minHeight: '220px',
                resize: 'vertical',
                fontSize: '13px',
                lineHeight: 1.55,
              }}
            />

            <div
              style={{
                flexShrink: 0,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                onClick={() => setShowSongPreview((v) => !v)}
                style={{
                  backgroundColor: palette.subtleSurface,
                  color: palette.textMuted,
                  border: `1px solid ${palette.secondaryBtnBorder}`,
                  padding: '8px 14px',
                  borderRadius: '9px',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                {showSongPreview ? 'Ocultar vista previa' : 'Ver vista previa'}
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setRawChordProModalOpen(false)}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '9px',
                    border: `1px solid ${palette.secondaryBtnBorder}`,
                    backgroundColor: palette.secondaryBtnBg,
                    color: palette.textPrimary,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const migrated = migrateLegacyChordProToSections(newChordPro);
                    setDraftSections(migrated);
                    setEditorSyncToken((t) => t + 1);
                    setEditingSongRecord((prev) =>
                      prev
                        ? {
                            ...prev,
                            content_chordpro: newChordPro,
                            sections_json: migrated,
                          }
                        : null
                    );
                    setRawChordProModalOpen(false);
                    setStatusMessage('Texto ChordPro sincronizado con el editor por secciones');
                  }}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '9px',
                    border: 'none',
                    backgroundColor: palette.primaryCtaBg,
                    color: '#ffffff',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Aplicar a secciones
                </button>
              </div>
            </div>

            {showSongPreview && (
              <div
                style={{
                  flexShrink: 0,
                  maxHeight: '320px',
                  overflowY: 'auto',
                  overflowX: 'auto',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  backgroundColor: palette.subtleSurface,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <ChordProRenderer
                  chordpro={newChordPro}
                  theme={resolvedTheme}
                  fontSizePx={16}
                  chordColor={activeChordColor}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {pdfModalOpen && activeEvent && (
        <div
          onClick={() => setPdfModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
            zIndex: 90,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              ...palette.cardStyle,
              width: '100%',
              maxWidth: '440px',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Exportar PDF del evento</h3>
              <button
                type="button"
                onClick={() => setPdfModalOpen(false)}
                style={{ border: 'none', background: 'transparent', color: palette.textSecondary, fontSize: '20px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: palette.textSecondary }}>
                ¿Qué deseas descargar?
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {(
                  [
                    { id: 'setlist', label: 'Listado de canciones' },
                    { id: 'lyrics', label: 'Letra de todas las canciones' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPdfExportMode(opt.id)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: `1.5px solid ${pdfExportMode === opt.id ? '#2563eb' : palette.borderColor}`,
                      backgroundColor: pdfExportMode === opt.id ? palette.activeSetlistBg : palette.subtleSurface,
                      color: palette.textPrimary,
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {pdfExportMode === 'lyrics' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: palette.textSecondary }}>
                  Contenido de las canciones
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  {(
                    [
                      { id: 'lyrics_only', label: 'Solo letra' },
                      { id: 'chords_only', label: 'Solo acordes' },
                      { id: 'lyrics_and_chords', label: 'Letra + acordes' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPdfContentMode(opt.id)}
                      style={{
                        padding: '9px 8px',
                        borderRadius: '10px',
                        border: `1.5px solid ${pdfContentMode === opt.id ? '#2563eb' : palette.borderColor}`,
                        backgroundColor: pdfContentMode === opt.id ? palette.activeSetlistBg : palette.subtleSurface,
                        color: palette.textPrimary,
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setPdfModalOpen(false)}
                style={{
                  padding: '9px 14px',
                  borderRadius: '9px',
                  border: `1px solid ${palette.secondaryBtnBorder}`,
                  backgroundColor: palette.secondaryBtnBg,
                  color: palette.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setPdfModalOpen(false);
                  handleExportActiveEventPdf(pdfExportMode, pdfContentMode);
                }}
                style={{
                  padding: '9px 18px',
                  borderRadius: '9px',
                  border: 'none',
                  backgroundColor: palette.primaryCtaBg,
                  color: '#ffffff',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Generar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedGroupId && (
        <>
          <InviteMemberModal
            open={inviteModalOpen}
            theme={resolvedTheme}
            groupId={selectedGroupId}
            onClose={() => setInviteModalOpen(false)}
            onInvited={async ({ message }) => {
              setGroupFeedback(message);
              await Promise.all([
                loadGroupMembers(selectedGroupId),
                loadGroupsAndInit(selectedGroupId),
              ]);
            }}
          />

          <BlockAvailabilityModal
            open={blockModalOpen}
            theme={resolvedTheme}
            groupId={selectedGroupId}
            userId={user.id}
            userName={user.name}
            defaultDate={blockDefaultDate}
            onClose={() => setBlockModalOpen(false)}
            onSave={(blk) => {
              void handleSaveAvailabilityBlock(blk);
            }}
          />

          {songToSubmitToLibrary && (
            <SubmitToLibraryModal
              groupId={selectedGroupId}
              song={songToSubmitToLibrary}
              theme={resolvedTheme}
              open={Boolean(songToSubmitToLibrary)}
              onClose={() => setSongToSubmitToLibrary(null)}
              onSubmitted={(result?: { publishedImmediately?: boolean }) => {
                const submittedSongId = songToSubmitToLibrary.id;
                setSongToSubmitToLibrary(null);
                void handleLibrarySubmitted(submittedSongId, result);
              }}
            />
          )}
        </>
      )}

      <RolesPermissionsModal
        open={rolesModalOpen}
        theme={resolvedTheme}
        onClose={() => setRolesModalOpen(false)}
      />
    </div>
  );
}