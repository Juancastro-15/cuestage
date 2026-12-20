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
  /^(?:este fichero es trabajo propio|el material contenido en esta página|para exclusivo uso privado|por lo que se prohibe|lacuerda\.net$|[×x]\s*$)/i;

function normalizeRepeatMarkers(text: string): string {
  return text
    .replace(/\/\/(?=\S)/g, '// ')
    .replace(/(\S)\/\//g, '$1 //')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function repairBrokenPdfLyrics(text: string): string {
  const repaired = text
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
    .replace(/\|/g, ' ')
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

function isFooterNoise(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (FOOTER_NOISE_RE.test(trimmed)) return true;
  if (/prohibe su reproducci[oó]n|fines comerciales|retransmisi[oó]n/i.test(trimmed)) {
    return true;
  }
  return false;
}

function parseMetadataFromFileName(fileName: string): { title: string; artist: string } {
  const base = fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s*\bacordes\b\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!base) {
    return { title: 'Canción desde PDF', artist: '' };
  }

  // Formato común de lacuerda.net: "MILAGROSO, Leeland Acordes.pdf"
  const commaParts = base.split(',').map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    return {
      title: commaParts[0],
      artist: commaParts.slice(1).join(', '),
    };
  }

  return { title: base, artist: '' };
}

interface WordSpan {
  start: number;
  end: number;
  text: string;
}

function getWordSpans(text: string): WordSpan[] {
  const spans: WordSpan[] = [];
  for (const match of text.matchAll(/\S+/g)) {
    const start = match.index ?? 0;
    const word = match[0];
    spans.push({ start, end: start + word.length, text: word });
  }
  return spans;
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

  const allSpans = getWordSpans(lyric);
  // Excluimos marcadores "//" como ancla preferente para que el acorde caiga en la palabra
  const lyricSpans = allSpans.filter((s) => s.text !== '//');
  const spans = lyricSpans.length > 0 ? lyricSpans : allSpans;

  if (spans.length === 0) return lyric;

  const chordSpan = Math.max(chordLine.trimEnd().length, 1);
  let lastSpanIdx = -1;

  const placements = chordMatches.map((m, idx) => {
    const rawIdx = m.index ?? 0;

    if (idx === 0 && rawIdx <= 3) {
      lastSpanIdx = 0;
      return { chord: m[0], pos: spans[0].start };
    }

    const ratio = Math.min(1, Math.max(0, rawIdx / chordSpan));
    const targetChar = ratio * lyric.length;

    let bestIdx = Math.max(0, lastSpanIdx);
    let bestDist = Infinity;

    for (let s = 0; s < spans.length; s++) {
      // Evita que acordes distintos se monten en la misma palabra si quedan palabras adelante
      if (s <= lastSpanIdx && lastSpanIdx < spans.length - 1) continue;
      const dist = Math.abs(spans[s].start - targetChar);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = s;
      }
    }

    lastSpanIdx = bestIdx;
    return { chord: m[0], pos: spans[bestIdx].start };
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
  if (isFooterNoise(line)) return false;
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
  const fromFile = parseMetadataFromFileName(fileName);
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  if (!normalized) {
    return {
      title: fromFile.title,
      artist: fromFile.artist,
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

  let title = fromFile.title;
  let artist = fromFile.artist;
  let originalKey: string | null = null;
  let bpm = '';

  const bodyLines: string[] = [];
  let i = 0;
  let headerLinesProcessed = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      bodyLines.push('');
      i += 1;
      continue;
    }

    if (isFooterNoise(trimmed)) {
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

    // Si la línea del encabezado coincide con el título o artista ya sacado del archivo, no la repetimos en el cuerpo
    if (headerLinesProcessed < 3 && isMetadataOrHeaderCandidate(trimmed)) {
      const lower = trimmed.toLowerCase();
      if (title && lower === title.toLowerCase()) {
        headerLinesProcessed += 1;
        i += 1;
        continue;
      }
      if (artist && lower === artist.toLowerCase()) {
        headerLinesProcessed += 1;
        i += 1;
        continue;
      }
      if (!artist) {
        artist = trimmed;
        headerLinesProcessed += 1;
        i += 1;
        continue;
      }
      headerLinesProcessed += 1;
      bodyLines.push(`{comment: ${trimmed}}`);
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
      !SECTION_RE.test(nextLine.trim()) &&
      !isFooterNoise(nextLine)
    ) {
      bodyLines.push(mergeChordsAndLyrics(line, nextLine));
      i += 2;
      continue;
    }

    if (isChordLine(line)) {
      // Mantiene barras instrumentales como "Eb | Bb | F | Gm7 | Bb (x2)" limpias
      if (line.includes('|')) {
        bodyLines.push(normalizeRepeatMarkers(trimmed));
      } else {
        const tokens = trimmed.split(/\s+/);
        const wrapped = tokens.map((c) => (CHORD_TOKEN_RE.test(c) ? `[${c}]` : c)).join(' ');
        bodyLines.push(normalizeRepeatMarkers(wrapped));
      }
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