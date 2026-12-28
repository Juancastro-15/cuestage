'use client';

import React from 'react';

interface CueStageBrandMarkProps {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string | null;
  showWordmark?: boolean;
}

export function CueStageBrandMark({
  dark = false,
  size = 'md',
  subtitle = null,
  showWordmark = true,
}: CueStageBrandMarkProps) {
  const dims =
    size === 'sm'
      ? { box: 28, radius: 9, text: 16 }
      : size === 'lg'
        ? { box: 42, radius: 13, text: 24 }
        : { box: 34, radius: 11, text: 19 };

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
      <img
        src="/icon.svg"
        alt="CueStage"
        width={dims.box}
        height={dims.box}
        style={{
          width: `${dims.box}px`,
          height: `${dims.box}px`,
          borderRadius: `${dims.radius}px`,
          flexShrink: 0,
          display: 'block',
          objectFit: 'cover',
        }}
      />

      {showWordmark && (
        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span
            style={{
              fontSize: `${dims.text}px`,
              fontWeight: 850,
              letterSpacing: '-0.035em',
              lineHeight: 1.05,
              color: dark ? '#f8fafc' : '#0f172a',
              whiteSpace: 'nowrap',
            }}
          >
            Cue<span style={{ color: dark ? '#60a5fa' : '#2563eb' }}>Stage</span>
          </span>
          {subtitle && (
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: dark ? '#94a3b8' : '#64748b',
                marginTop: '3px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}