'use client';

import React from 'react';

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

interface ChordProRendererProps {
  chordpro: string;
  stageMode?: boolean;
  fontSizePx?: number;
}

export function ChordProRenderer({
  chordpro,
  stageMode = false,
  fontSizePx = 20,
}: ChordProRendererProps) {
  const lines = chordpro.split(/\r?\n/);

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
                  marginRight: '4px',
                }}
              >
                <span
                  className="mono"
                  style={{
                    minHeight: stageMode ? `${Math.round(fontSizePx * 1.15)}px` : `${Math.round(fontSizePx * 1.05)}px`,
                    fontSize: stageMode ? `${Math.round(fontSizePx * 1.05)}px` : `${Math.round(fontSizePx * 0.92)}px`,
                    fontWeight: 800,
                    color: seg.chord ? (stageMode ? '#fde047' : '#38bdf8') : 'transparent',
                    userSelect: 'none',
                  }}
                >
                  {seg.chord ?? '·'}
                </span>
                <span
                  style={{
                    fontSize: `${fontSizePx}px`,
                    lineHeight: 1.35,
                    fontWeight: stageMode ? 600 : 400,
                    color: stageMode ? '#ffffff' : '#e2e8f0',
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