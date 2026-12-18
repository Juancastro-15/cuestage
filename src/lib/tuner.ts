const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export interface TunerReading {
  frequency: number;
  note: string;
  octave: number;
  cents: number; // -50 a +50
  midi: number;
}

export function frequencyToNote(freq: number, a4 = 440): TunerReading | null {
  if (!Number.isFinite(freq) || freq < 20 || freq > 4500) return null;

  const midiFloat = 69 + 12 * Math.log2(freq / a4);
  const midi = Math.round(midiFloat);
  const cents = (midiFloat - midi) * 100;
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;

  return {
    frequency: freq,
    note: NOTE_NAMES[noteIndex],
    octave,
    cents,
    midi,
  };
}

/**
 * Autocorrelación simple con rechazo de señal débil (RMS).
 * Sirve para guitarra, bajo, voz, piano y la mayoría de instrumentos en vivo.
 */
export function detectPitchAutocorrelation(
  buffer: Float32Array,
  sampleRate: number,
  a4 = 440,
  options?: { minRms?: number; minFreq?: number; maxFreq?: number }
): TunerReading | null {
  const minRms = options?.minRms ?? 0.006;
  const minFreq = options?.minFreq ?? 35;   // ~C#1 (cubre bajo 4 cuerdas)
  const maxFreq = options?.maxFreq ?? 1600; // cubre armónicos y violín

  const n = buffer.length;
  if (n < 64) return null;

  let rmsSq = 0;
  for (let i = 0; i < n; i++) {
    const s = buffer[i];
    rmsSq += s * s;
  }
  const rms = Math.sqrt(rmsSq / n);
  if (!Number.isFinite(rms) || rms < minRms) return null;

  // Quitar DC offset para evitar sesgo en la autocorrelación
  let mean = 0;
  for (let i = 0; i < n; i++) mean += buffer[i];
  mean /= n;

  const centered = new Float32Array(n);
  for (let i = 0; i < n; i++) centered[i] = buffer[i] - mean;

  const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxLag = Math.min(n - 2, Math.floor(sampleRate / minFreq));
  if (maxLag <= minLag) return null;

  const correlations = new Float32Array(maxLag + 1);
  let energy0 = 0;
  for (let i = 0; i < n; i++) energy0 += centered[i] * centered[i];
  if (energy0 <= 1e-9) return null;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    let energyLag = 0;
    const limit = n - lag;
    for (let i = 0; i < limit; i++) {
      const a = centered[i];
      const b = centered[i + lag];
      sum += a * b;
      energyLag += a * a + b * b;
    }
    correlations[lag] = energyLag > 0 ? (2 * sum) / energyLag : 0;
  }

  // Buscar el primer valle y luego el pico más alto normalizado
  let lag = minLag;
  while (lag < maxLag && correlations[lag] > correlations[lag + 1]) {
    lag++;
  }

  let bestLag = -1;
  let maxVal = 0.45; // confianza mínima para evitar ruido
  for (let i = lag; i <= maxLag; i++) {
    if (correlations[i] > maxVal) {
      maxVal = correlations[i];
      bestLag = i;
    }
  }

  if (bestLag <= minLag || bestLag >= maxLag) return null;

  // Interpolación parabólica sub-muestra
  const prev = correlations[bestLag - 1];
  const curr = correlations[bestLag];
  const next = correlations[bestLag + 1];
  const denom = prev - 2 * curr + next;
  const shift = denom !== 0 ? (0.5 * (prev - next)) / denom : 0;
  const refinedLag = bestLag + Math.max(-1, Math.min(1, shift));

  const freq = sampleRate / refinedLag;
  return frequencyToNote(freq, a4);
}

export function smoothReadings(
  history: TunerReading[],
  windowSize = 5,
  a4 = 440
): TunerReading | null {
  if (history.length === 0) return null;
  const slice = history.slice(-windowSize);

  const sortedFreqs = slice.map((r) => r.frequency).sort((a, b) => a - b);
  const medianFreq = sortedFreqs[Math.floor(sortedFreqs.length / 2)];

  return frequencyToNote(medianFreq, a4);
}