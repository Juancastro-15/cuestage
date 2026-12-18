'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  detectPitchAutocorrelation,
  frequencyToNote,
  smoothReadings,
  type TunerReading,
} from '@/lib/tuner';

const INSTRUMENT_PRESETS: Record<string, { label: string; notes: string[] }> = {
  chromatic: { label: 'Cromático (Todos)', notes: [] },
  guitar: { label: 'Guitarra (E estándar)', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  bass: { label: 'Bajo 4 cuerdas', notes: ['E1', 'A1', 'D2', 'G2'] },
  ukulele: { label: 'Ukelele', notes: ['G4', 'C4', 'E4', 'A4'] },
  violin: { label: 'Violín', notes: ['G3', 'D4', 'A4', 'E5'] },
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

export function UniversalTuner() {
  const [listening, setListening] = useState(false);
  const [a4, setA4] = useState(440);
  const [preset, setPreset] = useState<keyof typeof INSTRUMENT_PRESETS>('chromatic');
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [activeTone, setActiveTone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const a4Ref = useRef(a4);
  const historyRef = useRef<TunerReading[]>([]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const toneCtxRef = useRef<AudioContext | null>(null);
  const toneOscRef = useRef<OscillatorNode | null>(null);
  const toneGainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    a4Ref.current = a4;
    if (historyRef.current.length > 0) {
      const recalibrated = historyRef.current
        .map((item) => frequencyToNote(item.frequency, a4))
        .filter((item): item is TunerReading => item !== null);
      historyRef.current = recalibrated;
      setReading(smoothReadings(recalibrated, 5, a4));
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
    setListening(false);
    setReading(null);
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
      analyser.fftSize = 4096;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      streamRef.current = stream;
      historyRef.current = [];
      setListening(true);

      const data = new Float32Array(analyser.fftSize);
      const tick = () => {
        if (!analyserRef.current || !audioCtxRef.current) return;
        analyserRef.current.getFloatTimeDomainData(data);
        const pitch = detectPitchAutocorrelation(
          data,
          audioCtxRef.current.sampleRate,
          a4Ref.current
        );
        if (pitch) {
          historyRef.current = [...historyRef.current.slice(-7), pitch];
          const smoothed = smoothReadings(historyRef.current, 5, a4Ref.current);
          if (smoothed) setReading(smoothed);
        }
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

  const cents = reading ? Math.max(-50, Math.min(50, reading.cents)) : 0;
  const inTune = reading ? Math.abs(reading.cents) <= 5 : false;
  const needlePercent = ((cents + 50) / 100) * 100;

  return (
    <section
      style={{
        backgroundColor: '#0b1120',
        border: '1px solid #1e293b',
        borderRadius: '16px',
        padding: '20px',
        color: '#f8fafc',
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
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#94a3b8' }}>
            Modo cromático · Cualquier instrumento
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
          <span style={{ color: '#94a3b8' }}>Referencia (guía)</span>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as keyof typeof INSTRUMENT_PRESETS)}
            style={{
              backgroundColor: '#0f172a',
              color: '#f8fafc',
              border: '1px solid #334155',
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
          <span style={{ color: '#94a3b8' }}>Calibración A4: {a4} Hz</span>
          <input
            type="range"
            min={430}
            max={450}
            value={a4}
            onChange={(e) => setA4(Number(e.target.value))}
            style={{ accentColor: '#6366f1', cursor: 'pointer' }}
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
            color: '#94a3b8',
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
                color: '#fcd34d',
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
                  backgroundColor: isPlaying ? 'rgba(245, 158, 11, 0.2)' : '#0f172a',
                  color: isPlaying ? '#fde68a' : '#e2e8f0',
                  border: isPlaying ? '1px solid #f59e0b' : '1px solid #334155',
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
          backgroundColor: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: '14px',
          padding: '20px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ fontSize: '48px', fontWeight: 800, lineHeight: 1 }}>
          {reading ? (
            <>
              <span style={{ color: inTune ? '#34d399' : '#ffffff' }}>{reading.note}</span>
              <span style={{ fontSize: '22px', color: '#94a3b8', marginLeft: '4px' }}>
                {reading.octave}
              </span>
            </>
          ) : (
            <span style={{ color: '#475569' }}>--</span>
          )}
        </div>

        <div style={{ fontSize: '12px', color: '#94a3b8' }}>
          {reading
            ? `${reading.frequency.toFixed(1)} Hz · ${reading.cents >= 0 ? '+' : ''}${reading.cents.toFixed(0)} cents`
            : 'Toca una nota o cuerda cerca del micrófono'}
        </div>

        <div
          style={{
            position: 'relative',
            height: '12px',
            width: '100%',
            borderRadius: '999px',
            backgroundColor: '#1e293b',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              insetBlock: 0,
              left: '50%',
              width: '2px',
              transform: 'translateX(-50%)',
              backgroundColor: 'rgba(52, 211, 153, 0.75)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 0,
              width: '12px',
              height: '12px',
              borderRadius: '999px',
              transform: 'translateX(-50%)',
              left: `${needlePercent}%`,
              backgroundColor: inTune ? '#34d399' : '#818cf8',
              transition: 'left 75ms linear',
            }}
          />
        </div>
      </div>

      {error && (
        <p style={{ margin: 0, fontSize: '13px', color: '#f87171', fontWeight: 600 }}>{error}</p>
      )}
    </section>
  );
}