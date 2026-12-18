import React from 'react';

interface CueStageLogoProps {
  size?: number;
  showWordmark?: boolean;
  dark?: boolean;
}

export function CueStageLogo({
  size = 28,
  showWordmark = true,
  dark = false,
}: CueStageLogoProps) {
  const fg = dark ? '#f8fafc' : '#0f172a';
  const accent = '#2563eb';
  const cue = '#f59e0b';

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="10" fill={accent} />
        <path
          d="M11 24.5V12.2L24.5 9.5V21.5"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9.5" cy="24.5" r="3" fill="#ffffff" />
        <circle cx="23" cy="21.5" r="3" fill={cue} />
      </svg>
      {showWordmark && (
        <span
          style={{
            fontSize: `${Math.round(size * 0.68)}px`,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            color: fg,
            lineHeight: 1,
          }}
        >
          CueStage
        </span>
      )}
    </span>
  );
}