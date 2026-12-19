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

function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const chordCount = tokens.filter((t) => CHORD_TOKEN_RE.test(t)).length;
  return chordCount >= Math.ceil(tokens.length * 0.65);
}

function mergeChordsAndLyrics(chordLine: string, lyricLine: string): string {
  const chordMatches = [...chordLine.matchAll(/\S+/g)];
  if (chordMatches.length === 0) return lyricLine;

  const chords = chordMatches.map((m) => ({
    chord: m[0],
    index: m.index ?? 0,
  }));

  let out = '';
  let cursor = 0;

  for (const { chord, index } of chords) {
    const pos = Math.min(index, lyricLine.length);
    if (pos > cursor) {
      out += lyricLine.slice(cursor, pos);
      cursor = pos;
    }
    out += `[${chord}]`;
  }

  if (cursor < lyricLine.length) {
    out += lyricLine.slice(cursor);
  }

  return out.trimEnd();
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

    const keyMatch = trimmed.match(/^(?:tono|key| tonalidad)\s*[:\-]\s*([A-G][#b]?m?)/i);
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

    const nextLine = lines[i + 1]?.trimEnd() ?? '';
    if (isChordLine(line) && nextLine.trim() && !isChordLine(nextLine)) {
      bodyLines.push(mergeChordsAndLyrics(line, nextLine));
      i += 2;
      continue;
    }

    if (isChordLine(line)) {
      const wrapped = line
        .trim()
        .split(/\s+/)
        .map((c) => `[${c}]`)
        .join(' ');
      bodyLines.push(wrapped);
      i += 1;
      continue;
    }

    bodyLines.push(trimmed);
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