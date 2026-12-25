'use client';

import React, { useEffect, useMemo, useState } from 'react';

interface Segment {
  chord?: string;
  lyric: string;
}

function parseChordProLine(line: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /\[([^\]]+)\]([^\[]*)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      const plain = line.slice(lastIndex, match.index);
      if (plain) segments.push({ lyric: plain });
    }
    segments.push({
      chord: match[1].trim(),
      lyric: match[2] || ' ',
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    segments.push({ lyric: line.slice(lastIndex) });
  }

  if (segments.length === 0) {
    return [{ lyric: line || ' ' }];
  }

  return segments;
}

type RendererTheme = 'light' | 'dark' | 'system';

interface ChordProRendererProps {
  chordpro: string;
  stageMode?: boolean;
  fontSizePx?: number;
  theme?: RendererTheme;
  chordColor?: string;
}

function useResolvedRendererTheme(
  theme: RendererTheme | undefined,
  stageMode: boolean
): 'light' | 'dark' {
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemTheme(mq.matches ? 'dark' : 'light');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [theme]);

  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  if (theme === 'system') return systemTheme;
  return stageMode ? 'dark' : 'light';
}

export function ChordProRenderer({
  chordpro,
  stageMode = false,
  fontSizePx = 20,
  theme,
  chordColor,
}: ChordProRendererProps) {
  const resolvedTheme = useResolvedRendererTheme(theme, stageMode);
  const isDark = resolvedTheme === 'dark';

  const lines = useMemo(() => chordpro.split(/\r?\n/), [chordpro]);

  const resolvedChordColor = chordColor ?? (isDark ? '#fde047' : '#1d4ed8');
  const lyricColor = isDark ? '#ffffff' : '#0f172a';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: stageMode ? '22px' : '14px',
      }}
    >
      {lines.map((line, lineIdx) => {
        if (line.trim() === '') {
          return <div key={lineIdx} style={{ height: stageMode ? '18px' : '10px' }} />;
        }

        const segments = parseChordProLine(line);

        return (
          <div
            key={lineIdx}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              rowGap: '6px',
            }}
          >
            {segments.map((seg, segIdx) => (
              <span
                key={segIdx}
                style={{
                  display: 'inline-flex',
                  flexDirection: 'column',
                  marginRight: '8px',
                }}
              >
                <span
                  className="mono"
                  style={{
                    minHeight: stageMode
                      ? `${Math.round(fontSizePx * 1.15)}px`
                      : `${Math.round(fontSizePx * 1.05)}px`,
                    fontSize: stageMode
                      ? `${Math.round(fontSizePx * 1.05)}px`
                      : `${Math.round(fontSizePx * 0.92)}px`,
                    fontWeight: 800,
                    color: seg.chord ? resolvedChordColor : 'transparent',
                    paddingRight: '8px',
                    userSelect: 'none',
                  }}
                >
                  {seg.chord ?? '·'}
                </span>
                <span
                  style={{
                    fontSize: `${fontSizePx}px`,
                    lineHeight: 1.35,
                    fontWeight: stageMode ? 600 : 500,
                    color: lyricColor,
                    whiteSpace: 'pre',
                  }}
                >
                  {seg.lyric}
                </span>
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}