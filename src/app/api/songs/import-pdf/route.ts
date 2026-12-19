import { NextRequest, NextResponse } from 'next/server';
import * as pdfParseModule from 'pdf-parse';
import { parsePdfTextToChordPro } from '@/lib/pdf-chordpro';

export const runtime = 'nodejs';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

async function extractPdfText(buffer: Buffer): Promise<string> {
  const mod = pdfParseModule as unknown as {
    PDFParse?: new (opts: { data: Uint8Array }) => {
      getText: () => Promise<{ text?: string } | string>;
      destroy?: () => Promise<void> | void;
    };
    default?: (buf: Buffer) => Promise<{ text?: string }>;
  };

  if (typeof mod.PDFParse === 'function') {
    const parser = new mod.PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      if (typeof result === 'string') return result;
      return result?.text ?? '';
    } finally {
      await parser.destroy?.();
    }
  }

  if (typeof mod.default === 'function') {
    const parsed = await mod.default(buffer);
    return parsed?.text ?? '';
  }

  throw new Error('Unsupported pdf-parse export shape');
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Debes adjuntar un archivo PDF.' }, { status: 400 });
    }

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return NextResponse.json({ error: 'Solo se admiten archivos .pdf.' }, { status: 400 });
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: 'El PDF supera el límite de 10 MB.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const rawText = await extractPdfText(buffer);
    const song = parsePdfTextToChordPro(rawText, file.name);

    if (!song.hasExtractedText) {
      return NextResponse.json(
        {
          error:
            'El PDF no contiene texto seleccionable (parece escaneado). Usa ChordPro o pega la letra en el editor.',
          song,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ song });
  } catch (err) {
    console.error('[import-pdf] Error procesando PDF:', err);
    const message =
      process.env.NODE_ENV !== 'production' && err instanceof Error
        ? `No se pudo procesar el PDF: ${err.message}`
        : 'No se pudo procesar el archivo PDF.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}