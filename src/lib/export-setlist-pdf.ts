import type { CueStageSong, SongSectionBlock } from '@/types/song-structure';
import { migrateLegacyChordProToSections } from '@/lib/song-structure-migration';

export type PdfExportMode = 'setlist' | 'lyrics';
export type PdfContentMode = 'lyrics_only' | 'chords_only' | 'lyrics_and_chords';

export interface ExportSongSection {
  label: string;       // Ej: "IN", "V1", "PC", "C", "P", "I", "T", "F"
  repeat?: number;     // Ej: 2, 4, 12
  color?: 'green' | 'blue' | 'orange' | 'pink' | 'purple' | 'yellow' | 'gray';
}

export interface ExportSongBlock {
  code: string;
  label: string;
  chordPro: string;
}

export interface ExportSetlistItem {
  time?: string;       // Ej: "19:00"
  title: string;       // Ej: "Incomprensible Amor"
  artist?: string;     // Ej: "New Wine"
  key?: string;        // Ej: "C", "Bb", "Ab"
  tempo?: number;      // Ej: 59, 126
  timeSignature?: string;
  directorCues?: string | null;
  sections?: ExportSongSection[];
  blocks?: ExportSongBlock[];
}

export interface ExportSetlistPayload {
  eventTitle: string;  // Ej: "SERVICIO ESPECIAL MUJERES"
  eventDate: string;   // Ej: "21 de julio de 2026"
  groupName?: string;
  mode?: PdfExportMode;
  contentMode?: PdfContentMode;
  items: ExportSetlistItem[];
}

const SECTION_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  green:  { bg: '#f0fdf4', border: '#86efac', text: '#166534' },
  blue:   { bg: '#eff6ff', border: '#93c5fd', text: '#1e40af' },
  orange: { bg: '#fff7ed', border: '#fdba74', text: '#9a3412' },
  pink:   { bg: '#fdf2f8', border: '#f9a8d4', text: '#9d174d' },
  purple: { bg: '#faf5ff', border: '#d8b4fe', text: '#6b21a8' },
  yellow: { bg: '#fefce8', border: '#fde047', text: '#854d0e' },
  gray:   { bg: '#f8fafc', border: '#cbd5e1', text: '#334155' },
};

function getSectionTone(label: string, explicitColor?: string) {
  if (explicitColor && SECTION_COLORS[explicitColor]) return SECTION_COLORS[explicitColor];
  const l = label.toUpperCase();
  if (l.startsWith('IN') || l.startsWith('I')) return SECTION_COLORS.green;
  if (l.startsWith('V')) return SECTION_COLORS.blue;
  if (l.startsWith('PC')) return SECTION_COLORS.pink;
  if (l.startsWith('C')) return SECTION_COLORS.orange;
  if (l.startsWith('P')) return SECTION_COLORS.blue;
  if (l.startsWith('T')) return SECTION_COLORS.yellow;
  if (l.startsWith('F')) return SECTION_COLORS.purple;
  return SECTION_COLORS.gray;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function buildBlocksFromSong(song: CueStageSong): ExportSongBlock[] {
  const sourceSections: SongSectionBlock[] =
    Array.isArray(song.sections) && song.sections.length > 0
      ? song.sections
      : migrateLegacyChordProToSections(song.legacyChordPro ?? '');

  return sourceSections.map((sec) => ({
    code: sec.code || sec.kind,
    label: sec.label,
    chordPro: sec.chordPro ?? '',
  }));
}

export function songToExportItem(
  song: CueStageSong,
  time?: string,
  extra?: { directorCues?: string | null }
): ExportSetlistItem {
  const sectionById = new Map(song.sections.map((sec) => [sec.id, sec]));

  const validArrangement = (song.arrangement ?? []).filter((ref) =>
    sectionById.has(ref.sectionId)
  );

  const dedupedArrangement = validArrangement.filter((ref, idx) => {
    if (idx === 0) return true;
    const prev = validArrangement[idx - 1];
    const hasExplicitRepeat =
      (ref.repeat !== undefined && ref.repeat > 1) ||
      (prev.repeat !== undefined && prev.repeat > 1);
    return !(prev.sectionId === ref.sectionId && !hasExplicitRepeat);
  });

  const sections: ExportSongSection[] =
    dedupedArrangement.length > 0
      ? dedupedArrangement.map((ref) => {
          const sec = sectionById.get(ref.sectionId)!;
          return {
            label: sec.label,
            repeat: ref.repeat,
          };
        })
      : song.sections.map((sec) => ({
          label: sec.label,
        }));

  return {
    time,
    title: song.title,
    artist: song.artist,
    key: song.key,
    tempo: song.tempo,
    timeSignature: song.timeSignature,
    directorCues: extra?.directorCues ?? null,
    sections,
    blocks: buildBlocksFromSong(song),
  };
}

function parseChordProLine(line: string): { chords: string[]; lyrics: string } {
  const cleanedDirectives = line.replace(/\{[^}]*\}/g, '').trimEnd();
  const chords: string[] = [];
  let lyrics = '';

  const regex = /\[([^\]]+)\]([^\[]*)/g;
  const leadingMatch = cleanedDirectives.match(/^([^\[]+)/);
  let lastIndex = 0;

  if (leadingMatch) {
    lyrics += leadingMatch[1];
    lastIndex = leadingMatch[1].length;
  }

  regex.lastIndex = lastIndex;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleanedDirectives)) !== null) {
    const chord = match[1].trim();
    const text = match[2] ?? '';
    if (chord) chords.push(chord);
    lyrics += text;
  }

  if (!leadingMatch && chords.length === 0) {
    lyrics = cleanedDirectives;
  }

  return { chords, lyrics: lyrics.trim() };
}

function renderBlockContentHtml(chordPro: string, contentMode: PdfContentMode): string {
  const lines = chordPro.split(/\r?\n/);

  if (contentMode === 'chords_only') {
    const chordLines = lines
      .map((line) => parseChordProLine(line).chords)
      .filter((chords) => chords.length > 0);

    if (chordLines.length === 0) {
      return `<div class="muted-line">Sin acordes registrados</div>`;
    }

    return chordLines
      .map(
        (chords) =>
          `<div class="chord-only-row">${chords
            .map((c) => `<span class="chord-pill">${escapeHtml(c)}</span>`)
            .join('')}</div>`
      )
      .join('');
  }

  if (contentMode === 'lyrics_only') {
    return lines
      .map((line) => {
        const { lyrics } = parseChordProLine(line);
        if (!lyrics) return `<div class="spacer"></div>`;
        return `<div class="lyric-line">${escapeHtml(lyrics)}</div>`;
      })
      .join('');
  }

  // lyrics_and_chords
  return lines
    .map((line) => {
      const trimmed = line.replace(/\{[^}]*\}/g, '').trim();
      if (!trimmed) return `<div class="spacer"></div>`;

      const tokens: Array<{ chord: string; lyric: string }> = [];
      const regex = /\[([^\]]+)\]([^\[]*)/g;
      const leading = trimmed.match(/^([^\[]+)/);
      let lastIndex = 0;

      if (leading) {
        tokens.push({ chord: '', lyric: leading[1] });
        lastIndex = leading[1].length;
      }

      regex.lastIndex = lastIndex;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(trimmed)) !== null) {
        tokens.push({ chord: match[1].trim(), lyric: match[2] ?? '' });
      }

      if (tokens.length === 0) {
        return `<div class="lyric-line">${escapeHtml(trimmed)}</div>`;
      }

      const tokensHtml = tokens
        .map(
          (tok) => `<span class="token">
            <span class="chord">${tok.chord ? escapeHtml(tok.chord) : '&nbsp;'}</span>
            <span class="lyric">${tok.lyric ? escapeHtml(tok.lyric) : '&nbsp;'}</span>
          </span>`
        )
        .join('');

      return `<div class="combo-line">${tokensHtml}</div>`;
    })
    .join('');
}

function buildSetlistSummaryHtml(payload: ExportSetlistPayload): string {
  return payload.items
    .map((item) => {
      const chipsHtml = (item.sections ?? [])
        .map((sec) => {
          const tone = getSectionTone(sec.label, sec.color);
          const repeatHtml =
            sec.repeat && sec.repeat > 1
              ? `<span class="repeat">x ${sec.repeat}</span>`
              : '';
          return `<span class="chip" style="background:${tone.bg};border-color:${tone.border};color:${tone.text};">
            <strong>${escapeHtml(sec.label)}</strong>${repeatHtml}
          </span>`;
        })
        .join('');

      return `
        <article class="song-card">
          <div class="time">${escapeHtml(item.time || '--:--')}</div>
          <div class="main">
            <div class="title">${escapeHtml(item.title)}</div>
            ${item.artist ? `<div class="artist">${escapeHtml(item.artist)}</div>` : ''}
            ${chipsHtml ? `<div class="chips">${chipsHtml}</div>` : ''}
          </div>
          <div class="meta">
            ${item.key ? `<span class="badge">${escapeHtml(item.key)}</span>` : ''}
            ${item.tempo ? `<span class="badge">${item.tempo} Tempo</span>` : ''}
          </div>
        </article>
      `;
    })
    .join('');
}

function buildLyricsBookHtml(
  payload: ExportSetlistPayload,
  contentMode: PdfContentMode
): string {
  const modeLabel =
    contentMode === 'lyrics_only'
      ? 'Solo letra'
      : contentMode === 'chords_only'
        ? 'Solo acordes'
        : 'Letra y acordes';

  return payload.items
    .map((item, idx) => {
      const blocks = item.blocks && item.blocks.length > 0
        ? item.blocks
        : [{ code: 'S', label: 'Letra', chordPro: '' }];

      const blocksHtml = blocks
        .map((blk) => {
          const tone = getSectionTone(blk.label);
          return `
            <section class="block-card">
              <div class="block-header">
                <span class="chip" style="background:${tone.bg};border-color:${tone.border};color:${tone.text};">
                  <strong>${escapeHtml(blk.code)} · ${escapeHtml(blk.label)}</strong>
                </span>
              </div>
              <div class="block-body">
                ${renderBlockContentHtml(blk.chordPro, contentMode)}
              </div>
            </section>
          `;
        })
        .join('');

      const metaParts = [
        item.artist,
        item.key ? `Tono: ${item.key}` : null,
        item.tempo ? `${item.tempo} BPM` : null,
        item.timeSignature || null,
      ].filter(Boolean);

      return `
        <article class="song-sheet ${idx > 0 ? 'page-break' : ''}">
          <div class="sheet-top">
            <div>
              <div class="sheet-index">Canción ${idx + 1} de ${payload.items.length} · ${escapeHtml(modeLabel)}</div>
              <h2 class="sheet-title">${escapeHtml(item.title)}</h2>
              ${metaParts.length ? `<div class="sheet-meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
            </div>
            ${item.time ? `<div class="badge">${escapeHtml(item.time)}</div>` : ''}
          </div>
          ${item.directorCues ? `<div class="cue-box">Cue: ${escapeHtml(item.directorCues)}</div>` : ''}
          <div class="blocks">${blocksHtml}</div>
        </article>
      `;
    })
    .join('');
}

function buildSetlistHtml(payload: ExportSetlistPayload): string {
  const mode: PdfExportMode = payload.mode ?? 'setlist';
  const contentMode: PdfContentMode = payload.contentMode ?? 'lyrics_and_chords';

  const bodyContent =
    mode === 'lyrics'
      ? `<h2 class="section-title">Cancionero completo</h2><main class="book">${buildLyricsBookHtml(payload, contentMode)}</main>`
      : `<h2 class="section-title">Setlist</h2><main class="list">${buildSetlistSummaryHtml(payload)}</main>`;

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(payload.eventTitle)}</title>
  <style>
    @page { size: A4; margin: 14mm 12mm 16mm; }
    *, *::before, *::after { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #ffffff;
      color: #0f172a;
    }
    .header {
      text-align: center;
      margin-bottom: 18px;
      padding-bottom: 12px;
      border-bottom: 1px solid #e2e8f0;
    }
    .header h1 {
      margin: 0 0 4px;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .header .date {
      font-size: 13px;
      color: #475569;
      font-weight: 600;
    }
    .section-title {
      font-size: 14px;
      font-weight: 800;
      margin: 0 0 12px;
      color: #0f172a;
    }
    .list { display: flex; flex-direction: column; gap: 10px; }
    .song-card {
      display: grid;
      grid-template-columns: 52px 1fr auto;
      gap: 12px;
      align-items: start;
      padding: 12px 14px;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .time { font-size: 13px; font-weight: 800; color: #0f172a; padding-top: 2px; }
    .title { font-size: 15px; font-weight: 800; color: #0f172a; margin-bottom: 2px; }
    .artist { font-size: 12px; color: #64748b; margin-bottom: 8px; }
    .chips { display: flex; flex-wrap: wrap; gap: 5px; }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      font-size: 10px;
      line-height: 1.2;
    }
    .chip .repeat { font-weight: 700; opacity: 0.9; }
    .meta { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .badge {
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      color: #334155;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .book { display: flex; flex-direction: column; gap: 18px; }
    .song-sheet.page-break { break-before: page; page-break-before: always; }
    .sheet-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding-bottom: 10px;
      margin-bottom: 12px;
      border-bottom: 1.5px solid #e2e8f0;
    }
    .sheet-index { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .sheet-title { margin: 2px 0 4px; font-size: 20px; font-weight: 800; color: #0f172a; }
    .sheet-meta { font-size: 12px; color: #475569; }
    .cue-box {
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 12px;
    }
    .blocks { display: flex; flex-direction: column; gap: 10px; }
    .block-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 10px 12px;
      background: #f8fafc;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .block-header { margin-bottom: 6px; }
    .block-body { font-size: 13px; color: #0f172a; }
    .combo-line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 2px; margin-bottom: 6px; }
    .token { display: inline-flex; flex-direction: column; }
    .chord { font-size: 11px; font-weight: 800; color: #2563eb; min-height: 14px; padding-right: 5px; }
    .lyric { font-size: 13px; color: #0f172a; white-space: pre; }
    .lyric-line { font-size: 13px; line-height: 1.55; margin-bottom: 3px; }
    .chord-only-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
    .chord-pill {
      font-size: 11px;
      font-weight: 800;
      color: #1d4ed8;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .muted-line { font-size: 12px; color: #94a3b8; font-style: italic; }
    .spacer { height: 8px; }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <header class="header">
    <h1>${escapeHtml(payload.eventTitle)}</h1>
    <div class="date">${escapeHtml(payload.eventDate)}${payload.groupName ? ` · ${escapeHtml(payload.groupName)}` : ''}</div>
  </header>

  ${bodyContent}

  <footer class="footer">
    <span>Generado con CueStage</span>
    <span>CueStage PDF</span>
  </footer>
</body>
</html>`;
}

export function exportSetlistToPdf(payload: ExportSetlistPayload) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const html = buildSetlistHtml(payload);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      iframe.remove();
    }, 1500);
  };

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  const targetWin = iframe.contentWindow;

  if (!doc || !targetWin) {
    iframe.remove();
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) return;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 200);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      targetWin.focus();
      targetWin.print();
    } finally {
      cleanup();
    }
  };

  if (doc.readyState === 'complete') {
    setTimeout(triggerPrint, 150);
  } else {
    iframe.addEventListener('load', () => setTimeout(triggerPrint, 150), { once: true });
    setTimeout(triggerPrint, 800);
  }
}