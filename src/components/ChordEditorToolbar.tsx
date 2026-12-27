'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FLAT_SCALE,
  getSemitoneDiff,
  keyToSemitone,
  prefersFlats,
  SHARP_SCALE,
  transposeChord,
} from '@/lib/transpose'; // Ajusta la ruta si tu helper está en otra carpeta

interface ChordEditorToolbarProps {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (next: string) => void;
  originalKey: string;
}

const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const BASE_G_CHORDS = ['G', 'Am', 'Bm', 'C', 'D', 'Em7', 'D/F#'];

const QUALITIES = [
  { label: 'Mayor', suffix: '' },
  { label: 'Menor', suffix: 'm' },
  { label: '7', suffix: '7' },
  { label: 'maj7', suffix: 'maj7' },
  { label: 'm7', suffix: 'm7' },
  { label: 'sus2', suffix: 'sus2' },
  { label: 'sus4', suffix: 'sus4' },
];

const SECTIONS = ['[Intro]', '[Verso]', '[Pre-Coro]', '[Coro]', '[Puente]'];

export function ChordEditorToolbar({
  textareaRef,
  value,
  onChange,
  originalKey,
}: ChordEditorToolbarProps) {
  const normalizedRoot = useMemo(() => {
    const raw = (originalKey || 'G').trim();
    const idx = keyToSemitone(raw);
    const useFlats =
      raw.includes('b') || ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'].includes(raw);
    const scale = useFlats ? FLAT_SCALE : SHARP_SCALE;
    return scale[idx];
  }, [originalKey]);

  const [root, setRoot] = useState<string>(normalizedRoot);
  const [qualitySuffix, setQualitySuffix] = useState<string>('');
  const [bassNote, setBassNote] = useState<string>('');
  const [undoCount, setUndoCount] = useState<number>(0);
  const historyRef = useRef<string[]>([]);

  useEffect(() => {
    setRoot(normalizedRoot);
  }, [normalizedRoot]);

  const builtChord = useMemo(() => {
    const base = `${root}${qualitySuffix}`;
    return bassNote ? `${base}/${bassNote}` : base;
  }, [root, qualitySuffix, bassNote]);

  const scaleChords = useMemo(() => {
    const semitones = getSemitoneDiff('G', normalizedRoot);
    const useFlats = prefersFlats(normalizedRoot);
    return BASE_G_CHORDS.map((ch) => transposeChord(ch, semitones, useFlats));
  }, [normalizedRoot]);

  function pushAndSet(next: string) {
    historyRef.current = [...historyRef.current.slice(-24), value];
    setUndoCount(historyRef.current.length);
    onChange(next);
  }

  function handleUndo() {
    const prev = historyRef.current.pop();
    setUndoCount(historyRef.current.length);
    if (prev !== undefined) onChange(prev);
  }

  function insertAtCursor(token: string) {
    const el = textareaRef.current;
    if (!el) {
      pushAndSet(`${value}${value.endsWith('\n') || !value ? '' : ' '}${token}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + token + value.slice(end);
    pushAndSet(next);

    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function stripChords() {
    pushAndSet(value.replace(/\[[^\]]+\]/g, '').replace(/[ \t]{2,}/g, ' '));
  }

  function clearAll() {
    pushAndSet('');
  }

  const chipStyle: React.CSSProperties = {
    padding: '4px 9px',
    borderRadius: '999px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f8fafc',
    color: '#1e293b',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  };

  const selectStyle: React.CSSProperties = {
    padding: '6px 8px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: '12px',
    fontWeight: 600,
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '10px 12px',
        borderRadius: '12px',
        border: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '6px',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569', marginRight: '2px' }}>
            Acorde
          </span>
          <select
            value={root}
            onChange={(e) => setRoot(e.target.value)}
            style={selectStyle}
            aria-label="Nota raíz"
          >
            {ROOTS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            value={qualitySuffix}
            onChange={(e) => setQualitySuffix(e.target.value)}
            style={selectStyle}
            aria-label="Calidad"
          >
            {QUALITIES.map((q) => (
              <option key={q.label} value={q.suffix}>
                {q.label}
              </option>
            ))}
          </select>
          <select
            value={bassNote}
            onChange={(e) => setBassNote(e.target.value)}
            style={selectStyle}
            aria-label="Bajo"
          >
            <option value="">Sin bajo</option>
            {ROOTS.map((r) => (
              <option key={r} value={r}>
                /{r}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => insertAtCursor(`[${builtChord}]`)}
            style={{
              padding: '6px 11px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#4f46e5',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + [{builtChord}]
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoCount === 0}
            style={{ ...chipStyle, opacity: undoCount === 0 ? 0.45 : 1 }}
          >
            Deshacer
          </button>
          <button type="button" onClick={stripChords} style={chipStyle}>
            Quitar acordes
          </button>
          <button
            type="button"
            onClick={clearAll}
            style={{
              ...chipStyle,
              borderColor: '#fecaca',
              backgroundColor: '#fef2f2',
              color: '#b91c1c',
            }}
          >
            Limpiar
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          overflowX: 'auto',
          paddingBottom: '2px',
        }}
      >
        <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', flexShrink: 0 }}>
          {normalizedRoot}:
        </span>
        {scaleChords.map((ch) => (
          <button key={ch} type="button" onClick={() => insertAtCursor(`[${ch}]`)} style={chipStyle}>
            [{ch}]
          </button>
        ))}

        <span
          style={{
            width: '1px',
            height: '16px',
            backgroundColor: '#cbd5e1',
            margin: '0 4px',
            flexShrink: 0,
          }}
        />

        {SECTIONS.map((sec) => (
          <button key={sec} type="button" onClick={() => insertAtCursor(`${sec}\n`)} style={chipStyle}>
            {sec}
          </button>
        ))}
      </div>
    </div>
  );
}