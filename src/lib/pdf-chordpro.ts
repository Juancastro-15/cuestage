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

function normalizeRepeatMarkers(text: string): string {
  return text
    .replace(/\/\/(?=\S)/g, '// ')
    .replace(/(\S)\/\//g, '$1 //')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function repairBrokenPdfLyrics(text: string): string {
  const repaired = text
    // Une trozos de 1-2 letras con acento o minúsculas pegados a la palabra siguiente/anterior
    .replace(/\b([A-Za-zÁÉÍÓÚáéíóúñÑ]{1,2})\s+([áéíóúñ]{1,3})\b/g, (match, a, b) => {
      const pair = `${a} ${b}`.toLowerCase();
      const validPairs = new Set(['te va', 'se va', 'no es', 'si es', 'ya es', 'lo vi']);
      return validPairs.has(pair) ? match : `${a}${b}`;
    })
    .replace(/\b(Aqu)\s+(í)\s+(e)\s+(st)\s+(ás)\b/gi, 'Aquí estás')
    .replace(/\b(lu)\s+(z)\s+(en)\b/gi, 'luz en');

  return normalizeRepeatMarkers(repaired);
}

function normalizeChordLineForCheck(line: string): string {
  return line
    .replace(/\/\//g, ' ')
    .replace(/\(\s*x?\d+\s*\)|\bx\d+\b|\b\d+x\b/gi, ' ')
    .trim();
}

function isChordLine(line: string): boolean {
  const cleaned = normalizeChordLineForCheck(line);
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const chordCount = tokens.filter((t) => CHORD_TOKEN_RE.test(t)).length;
  return chordCount >= Math.ceil(tokens.length * 0.65);
}

function snapToWordStart(text: string, rawIndex: number): number {
  if (!text.length) return 0;
  let idx = Math.max(0, Math.min(rawIndex, text.length));

  if (idx < text.length && !/\s/.test(text[idx]) && idx > 0 && !/\s/.test(text[idx - 1])) {
    while (idx > 0 && !/\s/.test(text[idx - 1])) {
      idx -= 1;
    }
  }

  while (idx < text.length && /\s/.test(text[idx])) {
    idx += 1;
  }

  return idx;
}

function findChordAnchorIndex(lyric: string, rawIndex: number, chordSpan: number): number {
  if (!lyric.length) return 0;

  // Ancla acordes pegados al margen izquierdo al inicio de la letra
  if (rawIndex <= 2) return 0;

  const ratio = Math.min(1, Math.max(0, rawIndex / Math.max(chordSpan, 1)));
  const approx = Math.round(ratio * lyric.length);

  // Busca el inicio de palabra más cercano dentro de una tolerancia razonable
  let best = approx;
  let bestDist = Infinity;

  for (let i = 0; i < lyric.length; i++) {
    const isWordStart = i === 0 || (/\S/.test(lyric[i]) && /\s/.test(lyric[i - 1]));
    if (!isWordStart) continue;
    const dist = Math.abs(i - approx);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }

  return bestDist <= 4 ? best : snapToWordStart(lyric, approx);
}

function mergeChordsAndLyrics(chordLine: string, lyricLine: string): string {
  const lyric = repairBrokenPdfLyrics(lyricLine.trim().replace(/\s{2,}/g, ' '));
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
    return {
      chord: m[0],
      pos: findChordAnchorIndex(lyric, rawIdx, chordSpan),
    };
  });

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

  return normalizeRepeatMarkers(out);
}

function isMetadataOrHeaderCandidate(line: string): boolean {
  if (!line || line.length > 70) return false;
  if (line.includes('//')) return false;
  if (SECTION_RE.test(line)) return false;
  if (FOOTER_NOISE_RE.test(line)) return false;
  if (isChordLine(line)) return false;
  if (
    /^(?:tono|key|tonalidad|bpm|tempo|artista|artist|autor|banda|t[íi]tulo|title)\s*[:\-]/i.test(
      line
    )
  ) {
    return false;
  }
  return true;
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

  const rawLines = normalized.split('\n');
  const lines: string[] = [];
  for (let idx = 0; idx < rawLines.length; idx++) {
    const current = rawLines[idx].trimEnd();
    const prev = lines[lines.length - 1]?.trim();
    if (idx < 8 && current.trim() && prev && current.trim().toLowerCase() === prev.toLowerCase()) {
      continue;
    }
    lines.push(current);
  }

  let title = fallbackTitle || 'Canción desde PDF';
  let artist = '';
  let originalKey: string | null = null;
  let bpm = '';

  const bodyLines: string[] = [];
  let i = 0;
  let nonEmptyHeaderSeen = 0;

  while (i < lines.length) {
    const line = lines[i];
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

    // En PDFs tipo lacuerda.net suele venir primero el artista y debajo un título/subtítulo
    if (nonEmptyHeaderSeen === 0 && !artist && isMetadataOrHeaderCandidate(trimmed)) {
      artist = trimmed;
      nonEmptyHeaderSeen += 1;
      i += 1;
      continue;
    }

    if (nonEmptyHeaderSeen === 1 && isMetadataOrHeaderCandidate(trimmed)) {
      if (!fallbackTitle || fallbackTitle.toLowerCase() === 'canción desde pdf') {
        title = trimmed;
      } else if (trimmed.toLowerCase() !== title.toLowerCase()) {
        bodyLines.push(`{subtitle: ${trimmed}}`);
      }
      nonEmptyHeaderSeen += 1;
      i += 1;
      continue;
    }

    if (SECTION_RE.test(trimmed)) {
      const label = trimmed.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
      bodyLines.push(`{comment: ${label}}`);
      i += 1;
      continue;
    }

    const nextLine = lines[i + 1] ?? '';
    if (
      isChordLine(line) &&
      nextLine.trim() &&
      !isChordLine(nextLine) &&
      !SECTION_RE.test(nextLine.trim())
    ) {
      bodyLines.push(mergeChordsAndLyrics(line, nextLine));
      i += 2;
      continue;
    }

    if (isChordLine(line)) {
      const tokens = trimmed.split(/\s+/);
      const wrapped = tokens.map((c) => (CHORD_TOKEN_RE.test(c) ? `[${c}]` : c)).join(' ');
      bodyLines.push(normalizeRepeatMarkers(wrapped));
      i += 1;
      continue;
    }

    bodyLines.push(repairBrokenPdfLyrics(trimmed.replace(/\s{2,}/g, ' ')));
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