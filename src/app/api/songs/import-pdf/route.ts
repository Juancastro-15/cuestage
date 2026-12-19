import { NextRequest, NextResponse } from 'next/server';
import { parsePdfTextToChordPro } from '@/lib/pdf-chordpro';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

function ensurePdfGlobals() {
  const g = globalThis as Record<string, unknown>;
  if (!g.DOMMatrix) g.DOMMatrix = class DOMMatrix {};
  if (!g.ImageData) g.ImageData = class ImageData {};
  if (!g.Path2D) g.Path2D = class Path2D {};
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  ensurePdfGlobals();

  const pdfParseModule = await import('pdf-parse');
  const bytes = new Uint8Array(buffer);
  const mod = pdfParseModule as unknown as {
    PDFParse?: new (opts: Record<string, unknown>) => {
      getText: () => Promise<{ text?: string } | string>;
      destroy?: () => Promise<void> | void;
    };
    default?: (buf: Buffer) => Promise<{ text?: string }>;
  };

  if (typeof mod.PDFParse === 'function') {
    const parser = new mod.PDFParse({
      data: bytes,
      useWorkerFetch: false,
      isEvalSupported: false,
    });
    try {
      const result = await parser.getText();
      return typeof result === 'string' ? result : result?.text ?? '';
    } finally {
      await parser.destroy?.().catch(() => {});
    }
  }

  if (typeof mod.default === 'function') {
    const parsed = await mod.default(buffer);
    return parsed?.text ?? '';
  }

  throw new Error('No se encontró una exportación compatible de pdf-parse');
}