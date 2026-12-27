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
      ? { box: 28, radius: 9, text: 16, svg: 18 }
      : size === 'lg'
        ? { box: 42, radius: 13, text: 24, svg: 26 }
        : { box: 34, radius: 11, text: 19, svg: 22 };

  const gradId = React.useId().replace(/:/g, '');

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
      <span
        style={{
          width: `${dims.box}px`,
          height: `${dims.box}px`,
          borderRadius: `${dims.radius}px`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          background: `linear-gradient(135deg, #4f46e5 0%, #2563eb 58%, #0ea5e9 100%)`,
          boxShadow: dark
            ? '0 8px 20px rgba(37, 99, 235, 0.35), inset 0 1px 0 rgba(255,255,255,0.28)'
            : '0 8px 18px rgba(37, 99, 235, 0.24), inset 0 1px 0 rgba(255,255,255,0.35)',
        }}
      >
        <svg
          width={dims.svg}
          height={dims.svg}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="6" y1="6" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#dbeafe" />
            </linearGradient>
          </defs>
          {/* Aro de compás / escenario */}
          <circle
            cx="18"
            cy="18"
            r="12.5"
            stroke={`url(#${gradId})`}
            strokeWidth="2.1"
            strokeDasharray="58 20"
            strokeLinecap="round"
            opacity="0.92"
          />
          {/* Nota / pulso de metrónomo */}
          <path
            d="M14.5 23.5V12.6L24.2 10.6V20.8"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12.8" cy="23.8" r="2.8" fill="#ffffff" />
          {/* Marcador "CUE" en vivo */}
          <circle cx="22.5" cy="21" r="3.4" fill="#facc15" />
          <circle cx="22.5" cy="21" r="1.3" fill="#0f172a" />
        </svg>
      </span>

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