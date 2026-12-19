export interface ParsedPdfSong {
  title: string;
  artist: string;
  originalKey: string | null;
  bpm: string;
  chordpro: string;
  hasExtractedText: boolean;
}

const CHORD_TOKEN_RE =
  /^(?:[A-G][#b]?)(?:m|maj|min|dim|aug|sus|add)?[0-9]*(?:\/[A-G][#b]?)?$/;

const SECTION_RE =
  /^(?:intro|verso(?:\s+\d+)?|pre\s*-?\s*coro|coro(?:\s+\d+)?|puente(?:\s+\d+)?|solo(?:\s+\d+)?|interludio|final|outro|tag|coro\s+final)$/i;

const FOOTER_NOISE_RE =
  /^(?:este fichero es trabajo propio|el material contenido en esta página|lacuerda\.net$)/i;

function isChordLine(line: string): boolean {
  const cleaned = line.replace(/\/\//g, ' ').replace(/[()xX0-9]+/g, (m) =>
    /^(?:x\d+|\d+x|\(\s*x?\d+\s*\))$/i.test(m) ? ' ' : m
  );
  const tokens = cleaned.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const chordCount = tokens.filter((t) => CHORD_TOKEN_RE.test(t)).length;
  return chordCount >= Math.ceil(tokens.length * 0.65);
}

function snapToWordStart(text: string, rawIndex: number): number {
  if (!text.length) return 0;
  let idx = Math.max(0, Math.min(rawIndex, text.length));

  // Si cae dentro de una palabra, retrocede al inicio de esa palabra
  if (idx < text.length && !/\s/.test(text[idx]) && idx > 0 && !/\s/.test(text[idx - 1])) {
    while (idx > 0 && !/\s/.test(text[idx - 1])) {
      idx -= 1;
    }
  }

  // Salta espacios iniciales para pegar el acorde al inicio de la palabra
  while (idx < text.length && /\s/.test(text[idx])) {
    idx += 1;
  }

  return idx;
}

function mergeChordsAndLyrics(chordLine: string, lyricLine: string): string {
  const lyric = lyricLine.trim().replace(/\s{2,}/g, ' ');
  const chordMatches = [...chordLine.matchAll(/\S+/g)].filter((m) =>
    CHORD_TOKEN_RE.test(m[0])
  );

  if (chordMatches.length === 0) return lyric;
  if (!lyric) {
    return chordMatches.map((m) => `[${m[0]}]`).join(' ');
  }

  const chordSpan = Math.max(chordLine.trimEnd().length, 1);
  const placements = chordMatches.map((m) => {
    const rawIdx = m.index ?? 0;
    const ratio = rawIdx / chordSpan;
    const mappedIndex = Math.round(ratio * lyric.length);
    return {
      chord: m[0],
      pos: snapToWordStart(lyric, mappedIndex),
    };
  });

  // Agrupa acordes que caen en la misma posición para no duplicar cortes
  const byPos = new Map<number, string[]>();
  for (const p of placements) {
    const list = byPos.get(p.pos) ?? [];
    if (!list.includes(p.chord)) list.push(p.chord);
    byPos.set(p.pos, list);
  }

  const sortedPositions = [...byPos.keys()].sort((a, b) => a - b);
  let out = '';
  let cursor = 0;

  for (const pos of sortedPositions) {
    if (pos > cursor) {
      out += lyric.slice(cursor, pos);
      cursor = pos;
    }
    const tags = (byPos.get(pos) ?? []).map((c) => `[${c}]`).join('');
    out += tags;
  }

  if (cursor < lyric.length) {
    out += lyric.slice(cursor);
  }

  return out
    .replace(/\](\S)/g, ']$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function parsePdfTextToChordPro(rawText: string, fileName: string): ParsedPdfSong {
  const fallbackTitle = fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  if (!normalized) {
    return {
      title: fallbackTitle || 'Canción desde PDF',
      artist: '',
      originalKey: null,
      bpm: '',
      chordpro: '',
      hasExtractedText: false,
    };
  }

  const lines = normalized.split('\n');
  let title = fallbackTitle || 'Canción desde PDF';
  let artist = '';
  let originalKey: string | null = null;
  let bpm = '';

  const bodyLines: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      bodyLines.push('');
      i += 1;
      continue;
    }

    if (FOOTER_NOISE_RE.test(trimmed)) {
      i += 1;
      continue;
    }

    const keyMatch = trimmed.match(/^(?:tono|key|tonalidad)\s*[:\-]\s*([A-G][#b]?m?)/i);
    if (keyMatch && i < 8) {
      originalKey = keyMatch[1];
      i += 1;
      continue;
    }

    const bpmMatch = trimmed.match(/^(?:bpm|tempo)\s*[:\-]\s*(\d{2,3})/i);
    if (bpmMatch && i < 8) {
      bpm = bpmMatch[1];
      i += 1;
      continue;
    }

    const artistMatch = trimmed.match(/^(?:artista|artist|autor|banda)\s*[:\-]\s*(.+)$/i);
    if (artistMatch && i < 8) {
      artist = artistMatch[1].trim();
      i += 1;
      continue;
    }

    const titleMatch = trimmed.match(/^(?:t[íi]tulo|title)\s*[:\-]\s*(.+)$/i);
    if (titleMatch && i < 6) {
      title = titleMatch[1].trim();
      i += 1;
      continue;
    }

    if (i === 0 && !isChordLine(trimmed) && trimmed.length <= 90) {
      title = trimmed;
      i += 1;
      continue;
    }

    if (SECTION_RE.test(trimmed)) {
      const label = trimmed.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
      bodyLines.push(`{comment: ${label}}`);
      i += 1;
      continue;
    }

    const nextLine = lines[i + 1]?.trimEnd() ?? '';
    if (isChordLine(line) && nextLine.trim() && !isChordLine(nextLine) && !SECTION_RE.test(nextLine.trim())) {
      bodyLines.push(mergeChordsAndLyrics(line, nextLine));
      i += 2;
      continue;
    }

    if (isChordLine(line)) {
      const wrapped = line
        .trim()
        .split(/\s+/)
        .map((c) => (CHORD_TOKEN_RE.test(c) ? `[${c}]` : c))
        .join(' ');
      bodyLines.push(wrapped);
      i += 1;
      continue;
    }

    bodyLines.push(trimmed.replace(/\s{2,}/g, ' '));
    i += 1;
  }

  const chordpro = bodyLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  return {
    title,
    artist,
    originalKey,
    bpm,
    chordpro,
    hasExtractedText: chordpro.length > 0,
  };
}