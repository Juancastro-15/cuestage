'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  detectPitchAutocorrelation,
  frequencyToNote,
  smoothReadings,
  type TunerReading,
} from '@/lib/tuner';

export type TunerThemeMode = 'light' | 'dark' | 'system';

interface UniversalTunerProps {
  theme?: TunerThemeMode;
}

const INSTRUMENT_PRESETS: Record<string, { label: string; notes: string[] }> = {
  chromatic: { label: 'Cromático (Todos)', notes: [] },
  guitar: { label: 'Guitarra (E estándar)', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  bass: { label: 'Bajo 4 cuerdas', notes: ['E1', 'A1', 'D2', 'G2'] },
  ukulele: { label: 'Ukelele', notes: ['G4', 'C4', 'E4', 'A4'] },
  violin: { label: 'Violín', notes: ['G3', 'D4', 'A4', 'E5'] },
};

const PRESET_RANGES: Record<
  keyof typeof INSTRUMENT_PRESETS,
  { minFreq: number; maxFreq: number; minRms: number; minConfidence: number }
> = {
  chromatic: { minFreq: 55, maxFreq: 1200, minRms: 0.016, minConfidence: 0.68 },
  guitar: { minFreq: 75, maxFreq: 680, minRms: 0.015, minConfidence: 0.68 },
  bass: { minFreq: 35, maxFreq: 320, minRms: 0.016, minConfidence: 0.68 },
  ukulele: { minFreq: 220, maxFreq: 950, minRms: 0.015, minConfidence: 0.68 },
  violin: { minFreq: 180, maxFreq: 1400, minRms: 0.015, minConfidence: 0.68 },
};

const QUICK_REFERENCE_NOTES = ['A2', 'D3', 'G3', 'A3', 'C4', 'E4', 'A4'];

const NOTE_OFFSETS: Record<string, number> = {
  C: 0,
  'C#': 1,
  D: 2,
  'D#': 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  'G#': 8,
  A: 9,
  'A#': 10,
  B: 11,
};

function noteLabelToFrequency(label: string, a4 = 440): number | null {
  const match = /^([A-G]#?)(-?\d+)$/.exec(label.trim());
  if (!match) return null;
  const [, note, octaveStr] = match;
  const offset = NOTE_OFFSETS[note];
  if (offset === undefined) return null;
  const midi = (Number(octaveStr) + 1) * 12 + offset;
  return a4 * Math.pow(2, (midi - 69) / 12);
}

export function UniversalTuner({ theme = 'system' }: UniversalTunerProps) {
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>('light');
  const [listening, setListening] = useState(false);
  const [a4, setA4] = useState(440);
  const [preset, setPreset] = useState<keyof typeof INSTRUMENT_PRESETS>('chromatic');
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [needleCents, setNeedleCents] = useState(0);
  const [signalLevel, setSignalLevel] = useState(0);
  const [activeTone, setActiveTone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const a4Ref = useRef(a4);
  const presetRef = useRef(preset);
  const readingRef = useRef<TunerReading | null>(null);
  const historyRef = useRef<TunerReading[]>([]);
  const targetCentsRef = useRef(0);
  const currentCentsRef = useRef(0);
  const lastPitchTimeRef = useRef(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const toneCtxRef = useRef<AudioContext | null>(null);
  const toneOscRef = useRef<OscillatorNode | null>(null);
  const toneGainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemTheme(mq.matches ? 'dark' : 'light');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [theme]);

  const isDark = (theme === 'system' ? systemTheme : theme) === 'dark';

  const palette = isDark
    ? {
        cardBg: '#0b1120',
        cardBorder: '#1e293b',
        text: '#f8fafc',
        muted: '#94a3b8',
        surface: '#0f172a',
        surfaceBorder: '#334155',
        meterBg: '#1e293b',
        idleNote: '#475569',
        inTune: '#34d399',
        needle: '#818cf8',
        warn: '#fbbf24',
        toneActiveBg: 'rgba(245, 158, 11, 0.2)',
        toneActiveText: '#fde68a',
        toneActiveBorder: '#f59e0b',
        errorText: '#f87171',
      }
    : {
        cardBg: '#ffffff',
        cardBorder: '#e2e8f0',
        text: '#0f172a',
        muted: '#64748b',
        surface: '#f8fafc',
        surfaceBorder: '#cbd5e1',
        meterBg: '#e2e8f0',
        idleNote: '#94a3b8',
        inTune: '#16a34a',
        needle: '#4f46e5',
        warn: '#d97706',
        toneActiveBg: '#fef3c7',
        toneActiveText: '#92400e',
        toneActiveBorder: '#f59e0b',
        errorText: '#dc2626',
      };

  useEffect(() => {
    presetRef.current = preset;
    historyRef.current = [];
    readingRef.current = null;
    setReading(null);
    targetCentsRef.current = 0;

    if (analyserRef.current && audioCtxRef.current) {
      analyserRef.current.fftSize = preset === 'bass' ? 4096 : 2048;
    }
  }, [preset]);

  useEffect(() => {
    a4Ref.current = a4;
    if (historyRef.current.length > 0) {
      const recalibrated = historyRef.current
        .map((item) => frequencyToNote(item.frequency, a4))
        .filter((item): item is TunerReading => item !== null);
      historyRef.current = recalibrated;
      const smoothed = smoothReadings(recalibrated, 5, a4);
      readingRef.current = smoothed;
      setReading(smoothed);
      if (smoothed) targetCentsRef.current = Math.max(-50, Math.min(50, smoothed.cents));
    }
  }, [a4]);

  const stopTone = () => {
    try {
      toneOscRef.current?.stop();
      toneOscRef.current?.disconnect();
      toneGainRef.current?.disconnect();
      toneCtxRef.current?.close().catch(() => {});
    } catch {
      // Ignorar si ya estaba detenido
    }
    toneOscRef.current = null;
    toneGainRef.current = null;
    toneCtxRef.current = null;
    setActiveTone(null);
  };

  const toggleReferenceTone = async (label: string) => {
    if (activeTone === label) {
      stopTone();
      return;
    }

    const freq = noteLabelToFrequency(label, a4Ref.current);
    if (!freq) return;

    stopTone();

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.04);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      toneCtxRef.current = ctx;
      toneOscRef.current = osc;
      toneGainRef.current = gain;
      setActiveTone(label);
    } catch {
      setError('No se pudo reproducir el tono de referencia.');
    }
  };

  const stopTuner = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => {});
    rafRef.current = null;
    streamRef.current = null;
    audioCtxRef.current = null;
    analyserRef.current = null;
    historyRef.current = [];
    readingRef.current = null;
    targetCentsRef.current = 0;
    currentCentsRef.current = 0;
    setListening(false);
    setReading(null);
    setNeedleCents(0);
    setSignalLevel(0);
  };

  const startTuner = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = presetRef.current === 'bass' ? 4096 : 2048;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      streamRef.current = stream;
      historyRef.current = [];
      readingRef.current = null;
      lastPitchTimeRef.current = performance.now();
      setListening(true);

      const tick = (now: number) => {
        if (!analyserRef.current || !audioCtxRef.current) return;
        const fftSize = analyserRef.current.fftSize;
        const data = new Float32Array(fftSize);
        analyserRef.current.getFloatTimeDomainData(data);

        // Medidor rápido de ataque / RMS
        let sumSq = 0;
        for (let i = 0; i < fftSize; i++) sumSq += data[i] * data[i];
        const rms = Math.sqrt(sumSq / fftSize);
        const level = Math.min(1, Math.max(0, (rms - 0.008) / 0.14));
        setSignalLevel((prev) => prev + (level - prev) * 0.35);

        const range = PRESET_RANGES[presetRef.current] ?? PRESET_RANGES.chromatic;
        const pitch = detectPitchAutocorrelation(
          data,
          audioCtxRef.current.sampleRate,
          a4Ref.current,
          {
            minRms: range.minRms,
            minFreq: range.minFreq,
            maxFreq: range.maxFreq,
            minConfidence: range.minConfidence,
          }
        );

        if (pitch && rms >= range.minRms) {
          lastPitchTimeRef.current = now;
          const prev = historyRef.current[historyRef.current.length - 1];
          const isCloseNote = prev && Math.abs(prev.midi - pitch.midi) <= 1;

          if (isCloseNote) {
            historyRef.current = [...historyRef.current.slice(-5), pitch];
            const smoothed = smoothReadings(historyRef.current, 5, a4Ref.current) ?? pitch;
            readingRef.current = smoothed;
            setReading(smoothed);
            targetCentsRef.current = Math.max(-50, Math.min(50, smoothed.cents));
          } else {
            // Exige 1 confirmación cercana antes de cambiar de nota por ruido/armónicos
            historyRef.current = [pitch];
          }
        } else if (now - lastPitchTimeRef.current > 320) {
          historyRef.current = [];
          readingRef.current = null;
          setReading(null);
          targetCentsRef.current = 0;
        }

        // Amortiguación para evitar movimientos nerviosos con ruido residual
        const lerp = readingRef.current ? 0.16 : 0.08;
        currentCentsRef.current += (targetCentsRef.current - currentCentsRef.current) * lerp;
        setNeedleCents(currentCentsRef.current);

        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setError('No se pudo acceder al micrófono. Revisa los permisos del navegador o PWA.');
      stopTuner();
    }
  };

  useEffect(() => {
    return () => {
      stopTuner();
      stopTone();
    };
  }, []);

  const referenceNotes =
    INSTRUMENT_PRESETS[preset].notes.length > 0
      ? INSTRUMENT_PRESETS[preset].notes
      : QUICK_REFERENCE_NOTES;

  const clampedNeedle = Math.max(-50, Math.min(50, needleCents));
  const angleDeg = (clampedNeedle / 50) * 68; // -68° a +68°
  const inTune = reading ? Math.abs(reading.cents) <= 5 : false;
  const statusLabel = !reading
    ? listening
      ? 'ESCUCHANDO'
      : 'EN REPOSO'
    : inTune
      ? 'AFINADO'
      : reading.cents < 0
        ? 'BAJO'
        : 'ALTO';
  const statusColor = !reading
    ? palette.muted
    : inTune
      ? palette.inTune
      : palette.warn;

  const ticks = [-50, -35, -20, -10, -5, 0, 5, 10, 20, 35, 50];

  return (
    <section
      style={{
        backgroundColor: palette.cardBg,
        border: `1px solid ${palette.cardBorder}`,
        borderRadius: '16px',
        padding: '20px',
        color: palette.text,
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Afinador Universal</h2>
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: palette.muted }}>
            Filtro anti-ruido · {preset === 'bass' ? 'Buffer 4096 (graves)' : 'Buffer 2048 (baja latencia)'}
          </p>
        </div>

        <button
          type="button"
          onClick={listening ? stopTuner : startTuner}
          style={{
            backgroundColor: listening ? '#dc2626' : '#4f46e5',
            color: '#ffffff',
            border: 'none',
            borderRadius: '10px',
            padding: '10px 14px',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {listening ? 'Detener micrófono' : 'Activar micrófono'}
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '12px',
          fontSize: '13px',
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ color: palette.muted }}>Referencia (guía)</span>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as keyof typeof INSTRUMENT_PRESETS)}
            style={{
              backgroundColor: palette.surface,
              color: palette.text,
              border: `1px solid ${palette.surfaceBorder}`,
              borderRadius: '10px',
              padding: '9px 12px',
              fontSize: '13px',
            }}
          >
            {Object.entries(INSTRUMENT_PRESETS).map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ color: palette.muted }}>Calibración A4: {a4} Hz</span>
          <input
            type="range"
            min={430}
            max={450}
            value={a4}
            onChange={(e) => setA4(Number(e.target.value))}
            style={{ accentColor: palette.needle, cursor: 'pointer' }}
          />
        </label>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '12px',
            color: palette.muted,
          }}
        >
          <span>Tonos de referencia (toca para escuchar)</span>
          {activeTone && (
            <button
              type="button"
              onClick={stopTone}
              style={{
                background: 'none',
                border: 'none',
                color: palette.toneActiveText,
                fontWeight: 700,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Detener {activeTone}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {referenceNotes.map((n) => {
            const isPlaying = activeTone === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleReferenceTone(n)}
                style={{
                  backgroundColor: isPlaying ? palette.toneActiveBg : palette.surface,
                  color: isPlaying ? palette.toneActiveText : palette.text,
                  border: `1px solid ${isPlaying ? palette.toneActiveBorder : palette.surfaceBorder}`,
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  fontWeight: isPlaying ? 700 : 500,
                  cursor: 'pointer',
                }}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          backgroundColor: palette.surface,
          border: `1.5px solid ${inTune ? palette.inTune : palette.cardBorder}`,
          borderRadius: '14px',
          padding: '16px 18px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          boxShadow: inTune ? `0 0 0 3px ${palette.inTune}22` : 'none',
          transition: 'border-color 140ms ease, box-shadow 140ms ease',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '0.08em',
          }}
        >
          <span style={{ color: statusColor }}>{statusLabel}</span>
          <span style={{ color: palette.muted }}>
            {reading
              ? `${reading.frequency.toFixed(1)} Hz · ${reading.cents >= 0 ? '+' : ''}${reading.cents.toFixed(0)}c`
              : 'Toca una nota o cuerda cerca del micrófono'}
          </span>
        </div>

        <svg
          viewBox="0 0 320 148"
          style={{ width: '100%', maxWidth: '380px', height: 'auto', margin: '0 auto' }}
          aria-hidden="true"
        >
          <path
            d="M 28 132 A 132 132 0 0 1 292 132"
            fill="none"
            stroke={palette.meterBg}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 146 14 A 132 132 0 0 1 174 14"
            fill="none"
            stroke={palette.inTune}
            strokeWidth="10"
            strokeLinecap="round"
          />

          {ticks.map((t) => {
            const rad = ((t / 50) * 68 - 90) * (Math.PI / 180);
            const innerR = Math.abs(t) <= 5 ? 104 : t % 20 === 0 || t === 0 ? 108 : 115;
            const outerR = 124;
            const x1 = 160 + Math.cos(rad) * innerR;
            const y1 = 132 + Math.sin(rad) * innerR;
            const x2 = 160 + Math.cos(rad) * outerR;
            const y2 = 132 + Math.sin(rad) * outerR;
            return (
              <line
                key={t}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={t === 0 ? palette.inTune : palette.muted}
                strokeWidth={t === 0 ? 3 : 1.6}
                opacity={t === 0 ? 1 : 0.65}
              />
            );
          })}

          <g transform={`translate(160, 132) rotate(${angleDeg})`}>
            <line
              x1={0}
              y1={8}
              x2={0}
              y2={-114}
              stroke={inTune ? palette.inTune : palette.needle}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx={0} cy={0} r={8} fill={inTune ? palette.inTune : palette.needle} />
          </g>
        </svg>

        <div style={{ fontSize: '46px', fontWeight: 800, lineHeight: 1, marginTop: '-14px' }}>
          {reading ? (
            <>
              <span style={{ color: inTune ? palette.inTune : palette.text }}>{reading.note}</span>
              <span style={{ fontSize: '21px', color: palette.muted, marginLeft: '4px' }}>
                {reading.octave}
              </span>
            </>
          ) : (
            <span style={{ color: palette.idleNote }}>--</span>
          )}
        </div>

        <div
          style={{
            height: '5px',
            width: '100%',
            borderRadius: '999px',
            backgroundColor: palette.meterBg,
            overflow: 'hidden',
            marginTop: '4px',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${Math.round(signalLevel * 100)}%`,
              backgroundColor: inTune ? palette.inTune : palette.needle,
              transition: 'width 70ms linear',
            }}
          />
        </div>
      </div>

      {error && (
        <p style={{ margin: 0, fontSize: '13px', color: palette.errorText, fontWeight: 600 }}>
          {error}
        </p>
      )}
    </section>
  );
}