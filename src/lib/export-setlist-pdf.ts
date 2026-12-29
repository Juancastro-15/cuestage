import type { CueStageSong } from '@/types/song-structure';

export interface ExportSongSection {
  label: string;       // Ej: "IN", "V1", "PC", "C", "P", "I", "T", "F"
  repeat?: number;     // Ej: 2, 4, 12
  color?: 'green' | 'blue' | 'orange' | 'pink' | 'purple' | 'yellow' | 'gray';
}

export interface ExportSetlistItem {
  time?: string;       // Ej: "19:00"
  title: string;       // Ej: "Incomprensible Amor"
  artist?: string;     // Ej: "New Wine"
  key?: string;        // Ej: "C", "Bb", "Ab"
  tempo?: number;      // Ej: 59, 126
  sections?: ExportSongSection[];
}

export interface ExportSetlistPayload {
  eventTitle: string;  // Ej: "SERVICIO ESPECIAL MUJERES"
  eventDate: string;   // Ej: "21 de julio de 2026"
  groupName?: string;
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

export function songToExportItem(song: CueStageSong, time?: string): ExportSetlistItem {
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
    sections,
  };
}

function buildSetlistHtml(payload: ExportSetlistPayload): string {
  const rowsHtml = payload.items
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
      margin: 0 0 10px;
      color: #0f172a;
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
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
    .time {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      padding-top: 2px;
    }
    .title {
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 2px;
    }
    .artist {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 8px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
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
    .chip .repeat {
      font-weight: 700;
      opacity: 0.9;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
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

  <h2 class="section-title">Setlist</h2>
  <main class="list">${rowsHtml}</main>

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