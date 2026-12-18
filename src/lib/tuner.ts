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
  a4 = 440
): TunerReading | null {
  let rms = 0;
  for (let i = 0; i < buffer.length; i++) {
    rms += buffer[i] * buffer[i];
  }
  rms = Math.sqrt(rms / buffer.length);
  if (rms < 0.012) return null; // umbral de ruido de escenario

  // Recortar bordes por debajo del umbral para mejorar precisión
  let start = 0;
  let end = buffer.length - 1;
  const threshold = 0.2;
  while (start < buffer.length / 2 && Math.abs(buffer[start]) < threshold) start++;
  while (end > buffer.length / 2 && Math.abs(buffer[end]) < threshold) end--;

  const slice = buffer.slice(start, end);
  const size = slice.length;
  if (size < 32) return null;

  const correlations = new Float32Array(size);
  for (let lag = 0; lag < size; lag++) {
    let sum = 0;
    for (let i = 0; i < size - lag; i++) {
      sum += slice[i] * slice[i + lag];
    }
    correlations[lag] = sum;
  }

  // Buscar el primer valle y luego el pico máximo
  let dip = 0;
  while (dip < size - 1 && correlations[dip] > correlations[dip + 1]) dip++;

  let maxVal = -1;
  let bestLag = -1;
  for (let lag = dip; lag < size; lag++) {
    if (correlations[lag] > maxVal) {
      maxVal = correlations[lag];
      bestLag = lag;
    }
  }

  if (bestLag <= 0 || maxVal <= 0) return null;

  // Interpolación parabólica para afinar sub-muestra
  const prev = correlations[bestLag - 1] ?? maxVal;
  const next = correlations[bestLag + 1] ?? maxVal;
  const denom = prev - 2 * maxVal + next;
  const shift = denom !== 0 ? (0.5 * (prev - next)) / denom : 0;
  const refinedLag = bestLag + shift;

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