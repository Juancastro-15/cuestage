'use client';

import { useEffect, useRef, useState } from 'react';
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
      // Ignorar si el oscilador ya estaba detenido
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
    <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-slate-100 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Afinador Universal</h2>
          <p className="text-xs text-slate-400">Modo cromático · Cualquier instrumento</p>
        </div>
        <button
          type="button"
          onClick={listening ? stopTuner : startTuner}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${
            listening ? 'bg-rose-600 hover:bg-rose-500' : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          {listening ? 'Detener micrófono' : 'Activar micrófono'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Referencia (guía)</span>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as keyof typeof INSTRUMENT_PRESETS)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
          >
            {Object.entries(INSTRUMENT_PRESETS).map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Calibración A4: {a4} Hz</span>
          <input
            type="range"
            min={430}
            max={450}
            value={a4}
            onChange={(e) => setA4(Number(e.target.value))}
            className="accent-indigo-500"
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Tonos de referencia (toca para escuchar)</span>
          {activeTone && (
            <button
              type="button"
              onClick={stopTone}
              className="text-amber-300 hover:underline"
            >
              Detener {activeTone}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {referenceNotes.map((n) => {
            const isPlaying = activeTone === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleReferenceTone(n)}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  isPlaying
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl bg-slate-900/80 p-5 text-center space-y-3">
        <div className="text-5xl font-bold tracking-tight">
          {reading ? (
            <>
              <span className={inTune ? 'text-emerald-400' : 'text-white'}>{reading.note}</span>
              <span className="text-2xl text-slate-400 ml-1">{reading.octave}</span>
            </>
          ) : (
            <span className="text-slate-600">--</span>
          )}
        </div>

        <div className="text-xs text-slate-400">
          {reading
            ? `${reading.frequency.toFixed(1)} Hz · ${reading.cents >= 0 ? '+' : ''}${reading.cents.toFixed(0)} cents`
            : 'Toca una nota o cuerda cerca del micrófono'}
        </div>

        <div className="relative h-3 w-full rounded-full bg-slate-800 overflow-hidden">
          <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-emerald-400/70" />
          <div
            className={`absolute top-0 h-3 w-3 -translate-x-1/2 rounded-full transition-all duration-75 ${
              inTune ? 'bg-emerald-400' : 'bg-indigo-400'
            }`}
            style={{ left: `${needlePercent}%` }}
          />
        </div>
      </div>

      {error && <p className="text-sm text-rose-400">{error}</p>}
    </section>
  );
}