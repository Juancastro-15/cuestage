import type {
  CueStageSong,
  SectionKind,
  SetlistStructureRef,
  SongSectionBlock,
} from '@/types/song-structure';
import {
  migrateLegacyChordProToSections,
  sectionsToLegacyChordPro,
} from '@/lib/song-structure-migration';

const ALLOWED_KINDS = new Set<SectionKind>([
  'V', 'C', 'PC', 'P', 'IN', 'I', 'T', 'O', 'F',
]);

export interface SongApiRow {
  id: string;
  title: string;
  artist?: string | null;
  song_key?: string | null;
  tempo?: number | null;
  time_signature?: string | null;
  themes?: unknown;
  sections?: unknown;
  arrangement?: unknown;
  legacy_chord_pro?: string | null;
  chord_pro?: string | null;
}

export function sanitizeSections(raw: unknown, fallbackText?: string | null): SongSectionBlock[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return migrateLegacyChordProToSections(fallbackText);
  }

  const cleaned: SongSectionBlock[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const kind: SectionKind =
      typeof obj.kind === 'string' && ALLOWED_KINDS.has(obj.kind as SectionKind)
        ? (obj.kind as SectionKind)
        : 'V';
    const code = typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim().slice(0, 12) : kind;
    const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 40) : code;
    const chordPro = typeof obj.chordPro === 'string' ? obj.chordPro : '';
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `sec-${idx}`;

    cleaned.push({ id, kind, code, label, chordPro });
  });

  return cleaned.length > 0 ? cleaned : migrateLegacyChordProToSections(fallbackText);
}

export function sanitizeArrangement(
  raw: unknown,
  sections: SongSectionBlock[]
): SetlistStructureRef[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const validIds = new Set(sections.map((s) => s.id));

  const refs: SetlistStructureRef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const sectionId = typeof obj.sectionId === 'string' ? obj.sectionId : '';
    if (!validIds.has(sectionId)) continue;
    const repeatNum = typeof obj.repeat === 'number' && Number.isFinite(obj.repeat)
      ? Math.max(1, Math.min(99, Math.round(obj.repeat)))
      : 1;
    refs.push({ sectionId, repeat: repeatNum });
  }

  return refs.length > 0 ? refs : undefined;
}

export function rowToCueStageSong(row: SongApiRow): CueStageSong {
  const fallbackText = row.legacy_chord_pro ?? row.chord_pro ?? '';
  const sections = sanitizeSections(row.sections, fallbackText);
  const arrangement = sanitizeArrangement(row.arrangement, sections);
  const themes = Array.isArray(row.themes)
    ? row.themes.filter((t): t is string => typeof t === 'string')
    : [];

  return {
    id: row.id,
    title: row.title,
    artist: row.artist ?? undefined,
    key: row.song_key ?? undefined,
    tempo: row.tempo ?? undefined,
    timeSignature: row.time_signature ?? undefined,
    themes,
    sections,
    arrangement,
    legacyChordPro: fallbackText || sectionsToLegacyChordPro(sections),
  };
}