'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CueStageSong, SectionKind, SongSectionBlock } from '@/types/song-structure';
import { sectionsToLegacyChordPro } from '@/lib/song-structure-migration';

interface SectionCatalogItem {
  kind: SectionKind;
  code: string;
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

const SECTION_CATALOG: SectionCatalogItem[] = [
  { kind: 'V',  code: 'V',  label: 'Estrofa',      badgeBg: '#eff6ff', badgeText: '#1d4ed8', badgeBorder: '#93c5fd' },
  { kind: 'C',  code: 'C',  label: 'Coro',         badgeBg: '#fff7ed', badgeText: '#c2410c', badgeBorder: '#fdba74' },
  { kind: 'PC', code: 'PC', label: 'Pre-Coro',     badgeBg: '#fdf2f8', badgeText: '#be185d', badgeBorder: '#f9a8d4' },
  { kind: 'P',  code: 'P',  label: 'Puente',       badgeBg: '#eef2ff', badgeText: '#4338ca', badgeBorder: '#a5b4fc' },
  { kind: 'IN', code: 'IN', label: 'Intro',        badgeBg: '#f0fdf4', badgeText: '#15803d', badgeBorder: '#86efac' },
  { kind: 'I',  code: 'I',  label: 'Instrumental', badgeBg: '#ecfeff', badgeText: '#0e7490', badgeBorder: '#67e8f9' },
  { kind: 'T',  code: 'T',  label: 'Turnaround',   badgeBg: '#fefce8', badgeText: '#a16207', badgeBorder: '#fde047' },
  { kind: 'O',  code: 'O',  label: 'Outro',        badgeBg: '#faf5ff', badgeText: '#7e22ce', badgeBorder: '#d8b4fe' },
  { kind: 'F',  code: 'F',  label: 'Final',        badgeBg: '#f1f5f9', badgeText: '#334155', badgeBorder: '#cbd5e1' },
];

const TONALIDADES = [
  'C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'D#m', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Abm', 'Am', 'A#m', 'Bbm', 'Bm',
];

const CHORD_ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];

const CHORD_QUALITIES: Array<{ label: string; suffix: string }> = [
  { label: 'Mayor', suffix: '' },
  { label: 'Menor (m)', suffix: 'm' },
  { label: '7', suffix: '7' },
  { label: 'maj7', suffix: 'maj7' },
  { label: 'm7', suffix: 'm7' },
  { label: 'sus4', suffix: 'sus4' },
  { label: 'sus2', suffix: 'sus2' },
  { label: 'add9', suffix: 'add9' },
  { label: 'dim', suffix: 'dim' },
];

const CHORD_BASS_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Sin bajo', value: '' },
  ...CHORD_ROOTS.map((r) => ({ label: `/${r}`, value: r })),
];

const DIATONIC_MAJOR_CHORDS: Record<string, string[]> = {
  'C':  ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'C/E'],
  'C#': ['C#', 'D#m', 'Fm', 'F#', 'G#', 'A#m', 'C#/F'],
  'Db': ['Db', 'Ebm', 'Fm', 'Gb', 'Ab', 'Bbm', 'Db/F'],
  'D':  ['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'D/F#'],
  'Eb': ['Eb', 'Fm', 'Gm', 'Ab', 'Bb', 'Cm', 'Eb/G'],
  'E':  ['E', 'F#m', 'G#m', 'A', 'B', 'C#m', 'E/G#'],
  'F':  ['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'F/A'],
  'F#': ['F#', 'G#m', 'A#m', 'B', 'C#', 'D#m', 'F#/A#'],
  'Gb': ['Gb', 'Abm', 'Bbm', 'Cb', 'Db', 'Ebm', 'Gb/Bb'],
  'G':  ['G', 'Am', 'Bm', 'C', 'D', 'Em', 'G/B'],
  'Ab': ['Ab', 'Bbm', 'Cm', 'Db', 'Eb', 'Fm', 'Ab/C'],
  'A':  ['A', 'Bm', 'C#m', 'D', 'E', 'F#m', 'A/C#'],
  'Bb': ['Bb', 'Cm', 'Dm', 'Eb', 'F', 'Gm', 'Bb/D'],
  'B':  ['B', 'C#m', 'D#m', 'E', 'F#', 'G#m', 'B/D#'],
};

const DIATONIC_MINOR_CHORDS: Record<string, string[]> = {
  'Am':  ['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G'],
  'Bbm': ['Bbm', 'Cdim', 'Db', 'Ebm', 'Fm', 'Gb', 'Ab'],
  'Bm':  ['Bm', 'C#dim', 'D', 'Em', 'F#m', 'G', 'A'],
  'Cm':  ['Cm', 'Ddim', 'Eb', 'Fm', 'Gm', 'Ab', 'Bb'],
  'C#m': ['C#m', 'D#dim', 'E', 'F#m', 'G#m', 'A', 'B'],
  'Dm':  ['Dm', 'Edim', 'F', 'Gm', 'Am', 'Bb', 'C'],
  'Ebm': ['Ebm', 'Fdim', 'Gb', 'Abm', 'Bbm', 'Cb', 'Db'],
  'Em':  ['Em', 'F#dim', 'G', 'Am', 'Bm', 'C', 'D'],
  'Fm':  ['Fm', 'Gdim', 'Ab', 'Bbm', 'Cm', 'Db', 'Eb'],
  'F#m': ['F#m', 'G#dim', 'A', 'Bm', 'C#m', 'D', 'E'],
  'Gm':  ['Gm', 'Adim', 'Bb', 'Cm', 'Dm', 'Eb', 'F'],
  'G#m': ['G#m', 'A#dim', 'B', 'C#m', 'D#m', 'E', 'F#'],
  'Abm': ['Abm', 'Bbdim', 'Cb', 'Dbm', 'Ebm', 'Fb', 'Gb'],
};

function getQuickChordsForKey(key?: string): string[] {
  const clean = (key ?? '').trim();
  if (!clean) return ['C', 'F', 'G', 'Am', 'Dm', 'Em'];
  if (DIATONIC_MINOR_CHORDS[clean]) return DIATONIC_MINOR_CHORDS[clean];
  if (DIATONIC_MAJOR_CHORDS[clean]) return DIATONIC_MAJOR_CHORDS[clean];

  const root = clean.replace(/m(aj)?7?.*$/i, '');
  if (clean.endsWith('m') && !clean.endsWith('maj7') && DIATONIC_MINOR_CHORDS[`${root}m`]) {
    return DIATONIC_MINOR_CHORDS[`${root}m`];
  }
  return DIATONIC_MAJOR_CHORDS[root] ?? ['C', 'F', 'G', 'Am', 'Dm', 'Em'];
}

function normalizeRootForPicker(key?: string): string {
  const clean = (key ?? '').replace(/m(aj)?7?.*$/i, '').trim();
  return CHORD_ROOTS.includes(clean) ? clean : 'C';
}

function getCatalogMeta(kind: SectionKind): SectionCatalogItem {
  return SECTION_CATALOG.find((item) => item.kind === kind) ?? SECTION_CATALOG[0];
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sec-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `sec-${Math.random().toString(36).slice(2, 10)}`;
}

function sectionsSignature(sections: SongSectionBlock[]): string {
  return sections.map((s) => `${s.id}:${s.kind}:${s.code}:${s.chordPro}`).join('|');
}

function renderChordProLines(chordPro: string, isDark: boolean) {
  const lines = chordPro.split('\n');
  const chordColor = isDark ? '#93c5fd' : '#2563eb';
  const lyricColor = isDark ? '#f1f5f9' : '#0f172a';
  const plainColor = isDark ? '#cbd5e1' : '#334155';

  return lines.map((line, lineIdx) => {
    const tokens: Array<{ chord: string; lyric: string }> = [];
    const regex = /\[([^\]]+)\]([^\[]*)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    const leadingText = line.match(/^([^\[]+)/)?.[1];
    if (leadingText) {
      tokens.push({ chord: '', lyric: leadingText });
      lastIndex = leadingText.length;
    }

    regex.lastIndex = lastIndex;
    while ((match = regex.exec(line)) !== null) {
      tokens.push({ chord: match[1].trim(), lyric: match[2] ?? '' });
    }

    if (tokens.length === 0) {
      return (
        <div key={lineIdx} style={{ minHeight: '20px', fontSize: '14px', color: plainColor }}>
          {line || '\u00A0'}
        </div>
      );
    }

    return (
      <div
        key={lineIdx}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          gap: '2px',
          marginBottom: '6px',
        }}
      >
        {tokens.map((tok, i) => (
          <span key={i} style={{ display: 'inline-flex', flexDirection: 'column' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: chordColor,
                minHeight: '15px',
                paddingRight: '4px',
              }}
            >
              {tok.chord || '\u00A0'}
            </span>
            <span style={{ fontSize: '14px', color: lyricColor, whiteSpace: 'pre-wrap' }}>
              {tok.lyric || ' '}
            </span>
          </span>
        ))}
      </div>
    );
  });
}

interface SongSectionEditorProps {
  song: CueStageSong;
  theme?: 'light' | 'dark';
  syncToken?: number;
  onChange?: (nextSong: CueStageSong) => void;
  onSave?: (nextSong: CueStageSong) => void;
  onCancel?: () => void;
}

export function SongSectionEditor({
  song,
  theme = 'light',
  syncToken = 0,
  onChange,
  onSave,
  onCancel,
}: SongSectionEditorProps) {
  const isDark = theme === 'dark';

  const ui = {
    border: isDark ? '#1f2937' : '#e2e8f0',
    inputBorder: isDark ? '#334155' : '#cbd5e1',
    surface: isDark ? '#111827' : '#ffffff',
    subtleSurface: isDark ? '#0b1220' : '#f8fafc',
    textPrimary: isDark ? '#f8fafc' : '#0f172a',
    textSecondary: isDark ? '#94a3b8' : '#64748b',
    textMuted: isDark ? '#cbd5e1' : '#334155',
    pillBg: isDark ? '#1e1b4b' : '#eff6ff',
    pillText: isDark ? '#c7d2fe' : '#1d4ed8',
    dangerBg: isDark ? '#450a0a' : '#fef2f2',
    dangerBorder: isDark ? '#7f1d1d' : '#fecaca',
    dangerText: isDark ? '#fca5a5' : '#b91c1c',
  };

  const [draft, setDraft] = useState<CueStageSong>(song);
  const [activeSectionId, setActiveSectionId] = useState<string>(song.sections[0]?.id ?? '');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKinds, setSelectedKinds] = useState<SectionKind[]>(['V']);
  const [dirty, setDirty] = useState(false);

  const [chordRoot, setChordRoot] = useState<string>(() => normalizeRootForPicker(song.key));
  const [chordQuality, setChordQuality] = useState<string>('');
  const [chordBass, setChordBass] = useState<string>('');
  const [undoBySection, setUndoBySection] = useState<Record<string, string[]>>({});

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const lastAppliedTokenRef = useRef<number>(syncToken);
  const lastSongIdRef = useRef<string>(song.id);
  const lastSectionsSigRef = useRef<string>(sectionsSignature(song.sections));
  const pendingOnChangeRef = useRef<CueStageSong | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen]);

  useEffect(() => {
    const idChanged = song.id !== lastSongIdRef.current;
    const tokenChanged = syncToken !== lastAppliedTokenRef.current;
    const incomingSig = sectionsSignature(song.sections);
    const sectionsChangedExternally = incomingSig !== lastSectionsSigRef.current;

    if (!idChanged && !tokenChanged && !sectionsChangedExternally) return;

    lastSongIdRef.current = song.id;
    lastAppliedTokenRef.current = syncToken;
    lastSectionsSigRef.current = incomingSig;

    setDraft(song);
    setActiveSectionId((prev) =>
      prev && song.sections.some((s) => s.id === prev) ? prev : (song.sections[0]?.id ?? '')
    );

    if (idChanged) {
      setChordRoot(normalizeRootForPicker(song.key));
      setChordQuality('');
      setChordBass('');
      setUndoBySection({});
      setDirty(false);
    } else if (tokenChanged) {
      setDirty(true);
    }
  }, [song, syncToken]);

  useEffect(() => {
    if (!pendingOnChangeRef.current) return;
    const next = pendingOnChangeRef.current;
    pendingOnChangeRef.current = null;
    onChangeRef.current?.(next);
  }, [draft]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SECTION_CATALOG;
    return SECTION_CATALOG.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const currentKey = draft.key ?? '';
  const quickChords = useMemo(() => getQuickChordsForKey(currentKey), [currentKey]);
  const builtChordLabel = `${chordRoot}${chordQuality}${chordBass ? `/${chordBass}` : ''}`;
  const activeSectionUndoCount = (undoBySection[activeSectionId] ?? []).length;

  function updateDraft(updater: (prev: CueStageSong) => CueStageSong) {
    setDraft((prev) => {
      const next = updater(prev);
      const synced: CueStageSong = {
        ...next,
        legacyChordPro: sectionsToLegacyChordPro(next.sections),
      };
      lastSectionsSigRef.current = sectionsSignature(synced.sections);
      pendingOnChangeRef.current = synced;
      return synced;
    });
    setDirty(true);
  }

  function toggleKindSelection(kind: SectionKind) {
    setSelectedKinds((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind]
    );
  }

  function handleAddSelectedSections() {
    if (selectedKinds.length === 0) return;

    const created: SongSectionBlock[] = [];
    updateDraft((prev) => {
      const counts = new Map<SectionKind, number>();
      for (const sec of prev.sections) {
        counts.set(sec.kind, (counts.get(sec.kind) ?? 0) + 1);
      }

      for (const kind of selectedKinds) {
        const meta = getCatalogMeta(kind);
        const nextNum = (counts.get(kind) ?? 0) + 1;
        counts.set(kind, nextNum);

        created.push({
          id: createId(),
          kind,
          code: nextNum > 1 ? `${meta.code}${nextNum}` : meta.code,
          label: nextNum > 1 ? `${meta.label} ${nextNum}` : meta.label,
          chordPro: '',
        });
      }

      return {
        ...prev,
        sections: [...prev.sections, ...created],
      };
    });

    if (created[0]) {
      setActiveSectionId(created[0].id);
    }
    setIsModalOpen(false);
    setSearchQuery('');
  }

  function handleSectionTextChange(sectionId: string, value: string, recordUndo = false) {
    if (recordUndo) {
      const current = draft.sections.find((s) => s.id === sectionId)?.chordPro ?? '';
      setUndoBySection((prev) => ({
        ...prev,
        [sectionId]: [...(prev[sectionId] ?? []).slice(-15), current],
      }));
    }

    updateDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) =>
        sec.id === sectionId ? { ...sec, chordPro: value } : sec
      ),
    }));
  }

  function handleUndoActiveSection() {
    const targetId = activeSectionId || draft.sections[0]?.id;
    if (!targetId) return;
    const stack = undoBySection[targetId] ?? [];
    if (stack.length === 0) return;

    const previous = stack[stack.length - 1];
    setUndoBySection((prev) => ({
      ...prev,
      [targetId]: stack.slice(0, -1),
    }));
    handleSectionTextChange(targetId, previous, false);
  }

  function handleMoveSection(index: number, direction: -1 | 1) {
    const target = index + direction;
    updateDraft((prev) => {
      if (target < 0 || target >= prev.sections.length) return prev;
      const copy = [...prev.sections];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return { ...prev, sections: copy };
    });
  }

  function handleRemoveSection(sectionId: string) {
    const remaining = draft.sections.filter((sec) => sec.id !== sectionId);
    if (activeSectionId === sectionId) {
      setActiveSectionId(remaining[0]?.id ?? '');
    }
    updateDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((sec) => sec.id !== sectionId),
    }));
  }

  function insertChordAtCursor(chordToken: string) {
    const targetId = activeSectionId || draft.sections[0]?.id;
    if (!targetId) return;

    const textarea = textareaRefs.current[targetId];
    const currentSec = draft.sections.find((s) => s.id === targetId);
    if (!currentSec) return;

    const start = textarea?.selectionStart ?? currentSec.chordPro.length;
    const end = textarea?.selectionEnd ?? currentSec.chordPro.length;
    const nextText =
      currentSec.chordPro.slice(0, start) + chordToken + currentSec.chordPro.slice(end);

    handleSectionTextChange(targetId, nextText, true);

    requestAnimationFrame(() => {
      const el = textareaRefs.current[targetId];
      if (!el) return;
      el.focus();
      const caret = start + chordToken.length;
      el.setSelectionRange(caret, caret);
    });
  }

  const inputBase: React.CSSProperties = {
    display: 'block',
    width: '100%',
    marginTop: '4px',
    padding: '7px 10px',
    borderRadius: '8px',
    border: `1px solid ${ui.inputBorder}`,
    background: ui.subtleSurface,
    color: ui.textPrimary,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', color: ui.textPrimary }}>
      {/* Barra superior */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          paddingBottom: '12px',
          borderBottom: `1px solid ${ui.border}`,
        }}
      >
        <div style={{ flex: '1 1 260px' }}>
          <input
            type="text"
            value={draft.title}
            onChange={(e) => updateDraft((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="Introduce un título *"
            style={{
              width: '100%',
              fontSize: '22px',
              fontWeight: 800,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: ui.textPrimary,
            }}
          />
          <div style={{ fontSize: '12px', color: dirty ? '#c2410c' : ui.textSecondary, marginTop: '2px' }}>
            {dirty ? 'Cambios sin guardar' : 'Sincronizado'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              style={{
                padding: '8px 14px',
                borderRadius: '999px',
                border: `1px solid ${ui.inputBorder}`,
                background: ui.surface,
                color: ui.textMuted,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onSave?.(draft);
              setDirty(false);
            }}
            style={{
              padding: '8px 18px',
              borderRadius: '999px',
              border: 'none',
              background: '#2563eb',
              color: '#ffffff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Guardar
          </button>
        </div>
      </div>

      {/* Metadatos */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '10px',
        }}
      >
        <label style={{ fontSize: '12px', color: ui.textSecondary, fontWeight: 600 }}>
          Tonalidad
          <select
            value={currentKey}
            onChange={(e) => {
              const nextKey = e.target.value;
              updateDraft((prev) => ({ ...prev, key: nextKey }));
              if (nextKey) setChordRoot(normalizeRootForPicker(nextKey));
            }}
            style={inputBase}
          >
            {!currentKey && <option value="">Seleccionar tono...</option>}
            {currentKey && !TONALIDADES.includes(currentKey) && (
              <option value={currentKey}>{currentKey} (actual)</option>
            )}
            {TONALIDADES.map((tone) => (
              <option key={tone} value={tone}>
                {tone}
              </option>
            ))}
          </select>
        </label>
        <label style={{ fontSize: '12px', color: ui.textSecondary, fontWeight: 600 }}>
          Artista
          <input
            value={draft.artist ?? ''}
            onChange={(e) => updateDraft((prev) => ({ ...prev, artist: e.target.value }))}
            placeholder="Ej. New Wine"
            style={inputBase}
          />
        </label>
        <label style={{ fontSize: '12px', color: ui.textSecondary, fontWeight: 600 }}>
          Tempo (BPM)
          <input
            type="number"
            value={draft.tempo ?? ''}
            onChange={(e) =>
              updateDraft((prev) => ({
                ...prev,
                tempo: e.target.value ? Number(e.target.value) : undefined,
              }))
            }
            placeholder="120"
            style={inputBase}
          />
        </label>
        <label style={{ fontSize: '12px', color: ui.textSecondary, fontWeight: 600 }}>
          Compás
          <input
            value={draft.timeSignature ?? ''}
            onChange={(e) => updateDraft((prev) => ({ ...prev, timeSignature: e.target.value }))}
            placeholder="4/4"
            style={inputBase}
          />
        </label>
      </div>

      {/* Cinta de estructura */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        {draft.sections.map((sec) => {
          const meta = getCatalogMeta(sec.kind);
          const isActive = sec.id === activeSectionId;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSectionId(sec.id)}
              style={{
                padding: '5px 12px',
                borderRadius: '999px',
                border: `1.5px solid ${isActive ? '#2563eb' : meta.badgeBorder}`,
                background: meta.badgeBg,
                color: meta.badgeText,
                fontWeight: 800,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              {sec.code}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          style={{
            padding: '6px 14px',
            borderRadius: '999px',
            border: '1px dashed #2563eb',
            background: ui.pillBg,
            color: ui.pillText,
            fontWeight: 700,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          + Añadir secciones
        </button>
      </div>

      {/* Split: Editor + Vista previa */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '16px',
          alignItems: 'start',
        }}
      >
        {/* Columna izquierda: bloques */}
        <div
          style={{
            border: `1px solid ${ui.border}`,
            borderRadius: '16px',
            padding: '14px',
            background: ui.surface,
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '14px', color: ui.textPrimary }}>Editor por secciones</strong>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              style={{
                border: `1px solid ${ui.inputBorder}`,
                background: ui.subtleSurface,
                color: ui.textPrimary,
                borderRadius: '8px',
                padding: '4px 10px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              + Sección
            </button>
          </div>

          {draft.sections.length === 0 ? (
            <div style={{ padding: '28px 16px', textAlign: 'center', color: ui.textSecondary, fontSize: '13px' }}>
              No se añadieron secciones. Usa <strong>+ Añadir secciones</strong> para empezar.
            </div>
          ) : (
            draft.sections.map((sec, idx) => {
              const meta = getCatalogMeta(sec.kind);
              const isActive = sec.id === activeSectionId;

              return (
                <div
                  key={sec.id}
                  onClick={() => setActiveSectionId(sec.id)}
                  style={{
                    border: `2px solid ${isActive ? '#2563eb' : ui.border}`,
                    borderRadius: '12px',
                    padding: '10px 12px',
                    background: ui.subtleSurface,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '8px',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '2px 10px',
                        borderRadius: '999px',
                        background: meta.badgeBg,
                        color: meta.badgeText,
                        border: `1px solid ${meta.badgeBorder}`,
                        fontSize: '12px',
                        fontWeight: 800,
                      }}
                    >
                      {sec.code} · {sec.label}
                    </span>

                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSection(idx, -1);
                        }}
                        style={{ padding: '2px 7px', borderRadius: '6px', border: `1px solid ${ui.inputBorder}`, background: ui.surface, color: ui.textPrimary, cursor: 'pointer' }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.sections.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSection(idx, 1);
                        }}
                        style={{ padding: '2px 7px', borderRadius: '6px', border: `1px solid ${ui.inputBorder}`, background: ui.surface, color: ui.textPrimary, cursor: 'pointer' }}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveSection(sec.id);
                        }}
                        style={{
                          padding: '2px 7px',
                          borderRadius: '6px',
                          border: `1px solid ${ui.dangerBorder}`,
                          color: ui.dangerText,
                          background: ui.dangerBg,
                          cursor: 'pointer',
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  <textarea
                    ref={(el) => {
                      textareaRefs.current[sec.id] = el;
                    }}
                    value={sec.chordPro}
                    onFocus={() => setActiveSectionId(sec.id)}
                    onChange={(e) => handleSectionTextChange(sec.id, e.target.value, false)}
                    rows={4}
                    placeholder="[G]Escribe aquí la letra con [C]acordes..."
                    style={{
                      width: '100%',
                      resize: 'vertical',
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontSize: '14px',
                      lineHeight: 1.5,
                      color: ui.textPrimary,
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    }}
                  />
                </div>
              );
            })
          )}

          {/* Barra completa de acordes */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              padding: '10px 12px',
              borderRadius: '14px',
              border: `1px solid ${ui.border}`,
              background: ui.subtleSurface,
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: ui.textMuted }}>Acorde</span>

              <select
                aria-label="Raíz del acorde"
                value={chordRoot}
                onChange={(e) => setChordRoot(e.target.value)}
                style={{
                  padding: '5px 8px',
                  borderRadius: '8px',
                  border: `1px solid ${ui.inputBorder}`,
                  background: ui.surface,
                  color: ui.textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {CHORD_ROOTS.map((root) => (
                  <option key={root} value={root}>
                    {root}
                  </option>
                ))}
              </select>

              <select
                aria-label="Calidad del acorde"
                value={chordQuality}
                onChange={(e) => setChordQuality(e.target.value)}
                style={{
                  padding: '5px 8px',
                  borderRadius: '8px',
                  border: `1px solid ${ui.inputBorder}`,
                  background: ui.surface,
                  color: ui.textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {CHORD_QUALITIES.map((q) => (
                  <option key={q.label} value={q.suffix}>
                    {q.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Bajo del acorde"
                value={chordBass}
                onChange={(e) => setChordBass(e.target.value)}
                style={{
                  padding: '5px 8px',
                  borderRadius: '8px',
                  border: `1px solid ${ui.inputBorder}`,
                  background: ui.surface,
                  color: ui.textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {CHORD_BASS_OPTIONS.map((b) => (
                  <option key={b.label} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={draft.sections.length === 0}
                onClick={() => insertChordAtCursor(`[${builtChordLabel}]`)}
                style={{
                  border: 'none',
                  background: '#4f46e5',
                  color: '#ffffff',
                  borderRadius: '8px',
                  padding: '5px 11px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: draft.sections.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: draft.sections.length === 0 ? 0.5 : 1,
                }}
              >
                + [{builtChordLabel}]
              </button>

              <button
                type="button"
                disabled={activeSectionUndoCount === 0}
                onClick={handleUndoActiveSection}
                style={{
                  marginLeft: 'auto',
                  border: `1px solid ${ui.inputBorder}`,
                  background: ui.surface,
                  color: ui.textMuted,
                  borderRadius: '8px',
                  padding: '5px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: activeSectionUndoCount === 0 ? 'not-allowed' : 'pointer',
                  opacity: activeSectionUndoCount === 0 ? 0.5 : 1,
                }}
              >
                Deshacer
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: ui.textSecondary }}>
                {currentKey ? `${currentKey}:` : 'Sugeridos:'}
              </span>

              {quickChords.map((chord) => (
                <button
                  key={chord}
                  type="button"
                  disabled={draft.sections.length === 0}
                  onClick={() => insertChordAtCursor(`[${chord}]`)}
                  style={{
                    border: `1px solid ${ui.inputBorder}`,
                    background: ui.surface,
                    borderRadius: '999px',
                    padding: '4px 10px',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: ui.textPrimary,
                    cursor: draft.sections.length === 0 ? 'not-allowed' : 'pointer',
                    opacity: draft.sections.length === 0 ? 0.5 : 1,
                  }}
                >
                  [{chord}]
                </button>
              ))}

              <button
                type="button"
                disabled={draft.sections.length === 0}
                onClick={() => insertChordAtCursor('[]')}
                style={{
                  border: `1px solid ${ui.inputBorder}`,
                  background: ui.surface,
                  borderRadius: '999px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: ui.textMuted,
                  cursor: draft.sections.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: draft.sections.length === 0 ? 0.5 : 1,
                }}
              >
                []
              </button>
            </div>
          </div>
        </div>

        {/* Columna derecha: Vista previa */}
        <div
          style={{
            border: `1px solid ${ui.border}`,
            borderRadius: '16px',
            padding: '18px',
            background: ui.surface,
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: ui.textSecondary, fontWeight: 700 }}>Vista previa</div>
            <h3 style={{ margin: '4px 0 2px', fontSize: '20px', fontWeight: 800, color: ui.textPrimary }}>
              {draft.title || 'Canción sin título'}
            </h3>
            <div style={{ fontSize: '12px', color: ui.textSecondary }}>
              {[draft.artist, draft.key && `Tono: ${draft.key}`, draft.tempo && `${draft.tempo} BPM`, draft.timeSignature]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>

          {draft.sections.length === 0 ? (
            <div style={{ color: ui.textSecondary, fontSize: '13px' }}>Aún no hay nada que previsualizar.</div>
          ) : (
            draft.sections.map((sec) => {
              const meta = getCatalogMeta(sec.kind);
              return (
                <section
                  key={sec.id}
                  style={{
                    border: `1px solid ${ui.border}`,
                    borderRadius: '12px',
                    padding: '12px 14px',
                    background: ui.subtleSurface,
                  }}
                >
                  <div style={{ marginBottom: '8px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        padding: '2px 9px',
                        borderRadius: '999px',
                        background: meta.badgeBg,
                        color: meta.badgeText,
                        border: `1px solid ${meta.badgeBorder}`,
                        fontSize: '11px',
                        fontWeight: 800,
                      }}
                    >
                      {sec.code} · {sec.label}
                    </span>
                  </div>
                  {renderChordProLines(sec.chordPro, isDark)}
                </section>
              );
            })
          )}
        </div>
      </div>

      {/* Modal: Añadir nuevas secciones */}
      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'grid',
            placeItems: 'center',
            padding: '16px',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              background: ui.surface,
              color: ui.textPrimary,
              border: `1px solid ${ui.border}`,
              borderRadius: '18px',
              padding: '20px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Añadir nuevas secciones</h4>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ border: 'none', background: 'transparent', color: ui.textSecondary, fontSize: '18px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar una nueva sección..."
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                border: `1px solid ${ui.inputBorder}`,
                background: ui.subtleSurface,
                color: ui.textPrimary,
                fontSize: '14px',
              }}
            />

            <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {filteredCatalog.map((item) => {
                const checked = selectedKinds.includes(item.kind);
                return (
                  <label
                    key={item.kind}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: '10px',
                      border: `1px solid ${checked ? '#2563eb' : ui.border}`,
                      background: checked ? ui.pillBg : ui.subtleSurface,
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '999px',
                          display: 'grid',
                          placeItems: 'center',
                          background: item.badgeBg,
                          color: item.badgeText,
                          border: `1px solid ${item.badgeBorder}`,
                          fontSize: '11px',
                          fontWeight: 800,
                        }}
                      >
                        {item.code}
                      </span>
                      <span style={{ fontWeight: 700, fontSize: '14px', color: ui.textPrimary }}>{item.label}</span>
                    </span>

                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleKindSelection(item.kind)}
                    />
                  </label>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: `1px solid ${ui.inputBorder}`,
                  background: ui.surface,
                  color: ui.textMuted,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={selectedKinds.length === 0}
                onClick={handleAddSelectedSections}
                style={{
                  padding: '8px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#2563eb',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: selectedKinds.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                Añadir ({selectedKinds.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}