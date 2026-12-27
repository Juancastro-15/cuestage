export const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const FLAT_SCALE  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0, 'B#': 0,
  'C#': 1, Db: 1,
  D: 2,
  'D#': 3, Eb: 3,
  E: 4, Fb: 4,
  F: 5, 'E#': 5,
  'F#': 6, Gb: 6,
  G: 7,
  'G#': 8, Ab: 8,
  A: 9,
  'A#': 10, Bb: 10,
  B: 11, Cb: 11,
};

function normalizeKeyRoot(key: string): string {
  const match = key.trim().match(/^([A-Ga-g][#b]?)/);
  if (!match) return 'C';
  const raw = match[1];
  return raw[0].toUpperCase() + raw.slice(1);
}

export function keyToSemitone(key: string): number {
  const root = normalizeKeyRoot(key);
  return NOTE_TO_SEMITONE[root] ?? 0;
}

export function getSemitoneDiff(fromKey: string, toKey: string): number {
  const diff = (keyToSemitone(toKey) - keyToSemitone(fromKey)) % 12;
  return (diff + 12) % 12;
}

export function prefersFlats(targetKey: string): boolean {
  const clean = targetKey.trim();
  if (clean.includes('b')) return true;
  return ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm'].includes(clean);
}

export function transposeNote(note: string, semitones: number, useFlats = false): string {
  if (!note) return note;
  const normalized = note[0].toUpperCase() + note.slice(1);
  const current = NOTE_TO_SEMITONE[normalized];
  if (current === undefined) return note;

  const nextIndex = (((current + semitones) % 12) + 12) % 12;
  return useFlats ? FLAT_SCALE[nextIndex] : SHARP_SCALE[nextIndex];
}

export function transposeChord(chord: string, semitones: number, useFlats = false): string {
  if (!semitones) return chord;

  // Soporta acordes tipo Em7, F#maj7, C/E, Bb/D, etc.
  const parts = chord.split('/');
  const mainPart = parts[0];
  const bassPart = parts[1];

  const match = mainPart.match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return chord;

  const [, root, suffix] = match;
  const transposedRoot = transposeNote(root, semitones, useFlats);

  if (!bassPart) {
    return `${transposedRoot}${suffix}`;
  }

  const bassMatch = bassPart.match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!bassMatch) return `${transposedRoot}${suffix}/${bassPart}`;

  const [, bassRoot, bassSuffix] = bassMatch;
  const transposedBass = transposeNote(bassRoot, semitones, useFlats);
  return `${transposedRoot}${suffix}/${transposedBass}${bassSuffix}`;
}

export function transposeChordPro(
  chordProText: string,
  fromKey: string,
  toKey: string
): string {
  const semitones = getSemitoneDiff(fromKey, toKey);
  if (semitones === 0) return chordProText;

  const useFlats = prefersFlats(toKey);
  return chordProText.replace(/\[([^\]]+)\]/g, (_full, chordInside: string) => {
    const transposed = transposeChord(chordInside.trim(), semitones, useFlats);
    return `[${transposed}]`;
  });
}