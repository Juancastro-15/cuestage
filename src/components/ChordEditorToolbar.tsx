'use client';

import React, { useEffect, useMemo, useState } from 'react';

interface ChordEditorToolbarProps {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (nextValue: string) => void;
  originalKey: string;
}

const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const QUALITIES = ['', 'm', '7', 'm7', 'maj7', 'sus2', 'sus4', 'add9', 'dim'];
const SECTIONS = ['[Verso]', '[Coro]', '[Pre-Coro]', '[Puente]', '[Intro]'];
const SECTION_NAMES = new Set(['verso', 'coro', 'pre-coro', 'pre coro', 'puente', 'intro', 'outro', 'coro final']);

const DIATONIC_BY_KEY: Record<string, string[]> = {
  C: ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'G/B'],
  'C#': ['C#', 'D#m', 'Fm', 'F#', 'G#', 'A#m', 'G#/C'],
  D: ['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'A/C#'],
  Eb: ['Eb', 'Fm', 'Gm', 'Ab', 'Bb', 'Cm', 'Bb/D'],
  E: ['E', 'F#m', 'G#m', 'A', 'B', 'C#m', 'B/D#'],
  F: ['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'C/E'],
  'F#': ['F#', 'G#m', 'A#m', 'B', 'C#', 'D#m', 'C#/F'],
  G: ['G', 'Am', 'Bm', 'C', 'D', 'Em7', 'D/F#'],
  Ab: ['Ab', 'Bbm', 'Cm', 'Db', 'Eb', 'Fm', 'Eb/G'],
  A: ['A', 'Bm', 'C#m', 'D', 'E', 'F#m', 'E/G#'],
  Bb: ['Bb', 'Cm', 'Dm', 'Eb', 'F', 'Gm', 'F/A'],
  B: ['B', 'C#m', 'D#m', 'E', 'F#', 'G#m', 'F#/A#'],
};

function stripChordsKeepSections(chordpro: string): string {
  return chordpro.replace(/\[([^\]]+)\]/g, (match, inner: string) => {
    const clean = inner.trim().toLowerCase();
    return SECTION_NAMES.has(clean) ? match : '';
  });
}

export function ChordEditorToolbar({
  textareaRef,
  value,
  onChange,
  originalKey,
}: ChordEditorToolbarProps) {
  const normalizedKey = ROOTS.includes(originalKey) ? originalKey : 'G';
  const [root, setRoot] = useState(normalizedKey);
  const [quality, setQuality] = useState('');
  const [bassNote, setBassNote] = useState('');
  const [previousValue, setPreviousValue] = useState<string | null>(null);

  useEffect(() => {
    setRoot(normalizedKey);
  }, [normalizedKey]);

  const diatonicSuggestions = useMemo(
    () => DIATONIC_BY_KEY[normalizedKey] ?? [normalizedKey, `${normalizedKey}m`],
    [normalizedKey]
  );

  const applyEdit = (nextValue: string) => {
    setPreviousValue(value);
    onChange(nextValue);
  };

  const buildChordTag = () => {
    const slash = bassNote ? `/${bassNote}` : '';
    return `[${root}${quality}${slash}]`;
  };

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      applyEdit(value ? `${value} ${snippet}` : snippet);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${snippet}${value.slice(end)}`;
    applyEdit(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const hasChords = /\[(?!Verso\]|Coro\]|Pre-Coro\]|Pre Coro\]|Puente\]|Intro\]|Outro\]|Coro Final\])[^\]]+\]/i.test(value);

  return (
    <div
      style={{
        gridColumn: '1 / -1',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '10px 12px',
        borderRadius: '12px',
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginRight: '4px' }}>
          Insertar acorde:
        </span>

        <select
          value={root}
          onChange={(e) => setRoot(e.target.value)}
          aria-label="Nota raíz"
          style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', fontSize: '12px', fontWeight: 700 }}
        >
          {ROOTS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value)}
          aria-label="Tipo de acorde"
          style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', fontSize: '12px', fontWeight: 700 }}
        >
          {QUALITIES.map((q) => (
            <option key={q || 'maj'} value={q}>{q || 'Mayor'}</option>
          ))}
        </select>

        <select
          value={bassNote}
          onChange={(e) => setBassNote(e.target.value)}
          aria-label="Bajo opcional"
          style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', fontSize: '12px' }}
        >
          <option value="">Sin bajo /</option>
          {ROOTS.map((r) => (
            <option key={r} value={r}>/{r}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => insertAtCursor(buildChordTag())}
          style={{
            padding: '6px 12px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: '#4f46e5',
            color: '#fff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          + Insertar {buildChordTag()}
        </button>

        {hasChords && (
          <button
            type="button"
            onClick={() => applyEdit(stripChordsKeepSections(value))}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #fde68a',
              backgroundColor: '#fffbeb',
              color: '#92400e',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Quitar acordes
          </button>
        )}

        {previousValue !== null && previousValue !== value && (
          <button
            type="button"
            onClick={() => {
              const prev = previousValue;
              setPreviousValue(null);
              onChange(prev);
            }}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              color: '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Deshacer
          </button>
        )}

        {value.trim().length > 0 && (
          <button
            type="button"
            onClick={() => applyEdit('')}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #fecaca',
              backgroundColor: '#fef2f2',
              color: '#b91c1c',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Limpiar
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
        <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>
          Escala {normalizedKey}:
        </span>
        {diatonicSuggestions.map((chord) => (
          <button
            key={chord}
            type="button"
            onClick={() => insertAtCursor(`[${chord}]`)}
            style={{
              padding: '4px 9px',
              borderRadius: '999px',
              border: '1px solid #c7d2fe',
              backgroundColor: '#eef2ff',
              color: '#3730a3',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            [{chord}]
          </button>
        ))}

        <span style={{ width: '1px', height: '16px', backgroundColor: '#cbd5e1', margin: '0 2px' }} />

        {SECTIONS.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => insertAtCursor(`${sec}\n`)}
            style={{
              padding: '4px 8px',
              borderRadius: '7px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              color: '#334155',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {sec}
          </button>
        ))}
      </div>
    </div>
  );
}