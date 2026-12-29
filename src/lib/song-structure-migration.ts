import type { SectionKind, SongSectionBlock } from '@/types/song-structure';

interface SectionMeta {
  kind: SectionKind;
  code: string;
  label: string;
}

const SECTION_META: Record<SectionKind, SectionMeta> = {
  IN: { kind: 'IN', code: 'IN', label: 'Intro' },
  I: { kind: 'I', code: 'I', label: 'Instrumental' },
  V: { kind: 'V', code: 'V', label: 'Estrofa' },
  PC: { kind: 'PC', code: 'PC', label: 'Pre-Coro' },
  C: { kind: 'C', code: 'C', label: 'Coro' },
  P: { kind: 'P', code: 'P', label: 'Puente' },
  T: { kind: 'T', code: 'T', label: 'Turnaround' },
  O: { kind: 'O', code: 'O', label: 'Outro' },
  F: { kind: 'F', code: 'F', label: 'Final' },
};

function makeSectionId(index: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sec-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `sec-${index}-${Date.now().toString(36)}`;
}

function detectSectionHeader(line: string): { kind: SectionKind; customLabel?: string } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Soporta: [Verse 1], {start_of_chorus}, # Coro, CORO:, Intro (x2), V1:
  const bracketMatch = trimmed.match(/^\[([^\]]+)\]$/) ?? trimmed.match(/^\{(?:start_of_|so)([^}]+)\}$/i);
  const rawTag = bracketMatch
    ? bracketMatch[1]
    : trimmed.match(/^(?:#+\s*)?(intro|instru(?:mental)?|verso|estrofa|verse|pre[-\s]?coro|pre[-\s]?chorus|coro|chorus|puente|bridge|turnaround|interludio|outro|final|ending)(?:\s*\d+)?\s*:?$/i)?.[0];

  if (!rawTag) return null;

  const normalized = rawTag
    .replace(/[:#]/g, '')
    .replace(/\s*\(x\s*\d+\)\s*$/i, '')
    .trim()
    .toLowerCase();

  if (/^(intro|in)/.test(normalized)) return { kind: 'IN', customLabel: rawTag.trim() };
  if (/^(instru|interludio|inst|i\d*$)/.test(normalized)) return { kind: 'I', customLabel: rawTag.trim() };
  if (/^(pre[-\s]?coro|pre[-\s]?chorus|pc)/.test(normalized)) return { kind: 'PC', customLabel: rawTag.trim() };
  if (/^(coro|chorus|c\d*$)/.test(normalized)) return { kind: 'C', customLabel: rawTag.trim() };
  if (/^(puente|bridge|p\d*$)/.test(normalized)) return { kind: 'P', customLabel: rawTag.trim() };
  if (/^(turn|t\d*$)/.test(normalized)) return { kind: 'T', customLabel: rawTag.trim() };
  if (/^(outro|o\d*$)/.test(normalized)) return { kind: 'O', customLabel: rawTag.trim() };
  if (/^(final|ending|f\d*$)/.test(normalized)) return { kind: 'F', customLabel: rawTag.trim() };
  if (/^(verso|estrofa|verse|v\d*$)/.test(normalized)) return { kind: 'V', customLabel: rawTag.trim() };

  return null;
}

/**
 * Convierte una canción antigua (ChordPro o texto plano) a bloques estructurados.
 * Si no detecta encabezados de sección, crea una sola sección 'V' (Estrofa) con todo el texto.
 */
export function migrateLegacyChordProToSections(
  rawContent?: string | null,
  fallbackCode: SectionKind = 'V'
): SongSectionBlock[] {
  const source = (rawContent ?? '').replace(/\r\n/g, '\n').trim();
  if (!source) {
    const meta = SECTION_META[fallbackCode];
    return [{ id: makeSectionId(0), kind: meta.kind, code: meta.code, label: meta.label, chordPro: '' }];
  }

  const lines = source.split('\n');
  const sections: SongSectionBlock[] = [];
  let currentMeta = SECTION_META[fallbackCode];
  let currentCustomLabel: string | undefined;
  let buffer: string[] = [];
  let foundAnyHeader = false;

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (!text && !foundAnyHeader) return;
    const idx = sections.length;
    const base = SECTION_META[currentMeta.kind];
    const numberedCount = sections.filter((s) => s.kind === base.kind).length + 1;
    const code = foundAnyHeader && numberedCount > 1 ? `${base.code}${numberedCount}` : base.code;

    sections.push({
      id: makeSectionId(idx),
      kind: base.kind,
      code,
      label: currentCustomLabel || base.label,
      chordPro: text,
    });
    buffer = [];
    currentCustomLabel = undefined;
  };

  for (const line of lines) {
    // Ignora directivas ChordPro sueltas tipo {title: ...} o {key: G}
    if (/^\{(title|t|subtitle|st|artist|key|tempo|time):/i.test(line.trim())) {
      continue;
    }
    if (/^\{(?:end_of_|eo)[^}]+\}$/i.test(line.trim())) {
      flush();
      continue;
    }

    const header = detectSectionHeader(line);
    if (header) {
      foundAnyHeader = true;
      flush();
      currentMeta = SECTION_META[header.kind];
      currentCustomLabel = header.customLabel;
      continue;
    }

    buffer.push(line);
  }

  flush();

  if (sections.length === 0) {
    const meta = SECTION_META[fallbackCode];
    return [{ id: makeSectionId(0), kind: meta.kind, code: meta.code, label: meta.label, chordPro: source }];
  }

  return sections;
}

/**
 * Reconstruye un string ChordPro legible (útil para compatibilidad hacia atrás o búsquedas).
 */
export function sectionsToLegacyChordPro(sections: SongSectionBlock[]): string {
  return sections
    .map((sec) => {
      const header = `[${sec.label || sec.code}]`;
      return sec.chordPro.trim() ? `${header}\n${sec.chordPro.trim()}` : header;
    })
    .join('\n\n');
}