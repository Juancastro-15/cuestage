import { NextRequest, NextResponse } from 'next/server';
import { extractText, getDocumentProxy } from 'unpdf';
import { getSessionUser } from '@/lib/auth';
import { parsePdfTextToChordPro } from '@/lib/pdf-chordpro';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

async function extractPdfTextSafe(bytes: Uint8Array): Promise<{
  rawText: string;
  pageCount: number;
  pagesWithText: number;
}> {
  const pdf = await getDocumentProxy(bytes);

  try {
    const pageCount = pdf.numPages ?? 0;

    // Intento principal: página por página para evitar que una capa vacía o rota anule todo el PDF
    try {
      const result = await extractText(pdf, { mergePages: false });
      const pages = Array.isArray(result.text)
        ? result.text
        : result.text
          ? [result.text]
          : [];

      const cleanedPages = pages
        .map((p) => (typeof p === 'string' ? p.replace(/\u0000/g, '').trim() : ''))
        .filter((p) => p.length > 0);

      if (cleanedPages.length > 0) {
        return {
          rawText: cleanedPages.join('\n\n'),
          pageCount,
          pagesWithText: cleanedPages.length,
        };
      }
    } catch (perPageErr) {
      console.warn('[import-pdf] Falló extractText por página, reintentando fusionado:', perPageErr);
    }

    // Respaldo: extracción fusionada
    const merged = await extractText(pdf, { mergePages: true });
    const rawMerged = (
      Array.isArray(merged.text) ? merged.text.join('\n') : (merged.text ?? '')
    )
      .replace(/\u0000/g, '')
      .trim();

    return {
      rawText: rawMerged,
      pageCount,
      pagesWithText: rawMerged ? 1 : 0,
    };
  } finally {
    await (pdf as { destroy?: () => Promise<void> | void }).destroy?.();
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: 'No se pudo leer el formulario multipart.' },
      { status: 400 }
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Debes adjuntar un archivo PDF.' }, { status: 400 });
  }

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    return NextResponse.json({ error: 'Solo se admiten archivos .pdf.' }, { status: 400 });
  }

  if (file.size === 0 || file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: 'El PDF está vacío o supera el límite de 10 MB.' },
      { status: 400 }
    );
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { rawText, pageCount, pagesWithText } = await extractPdfTextSafe(bytes);
    const song = parsePdfTextToChordPro(rawText, file.name);

    if (!song.hasExtractedText) {
      return NextResponse.json(
        {
          error:
            'El PDF no contiene texto seleccionable (parece escaneado). Usa ChordPro o pega la letra en el editor.',
          meta: { pageCount, pagesWithText },
          song,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      song,
      meta: { pageCount, pagesWithText },
    });
  } catch (err) {
    console.error('[import-pdf] Error procesando PDF con unpdf:', err);
    return NextResponse.json(
      { error: 'No se pudo procesar el archivo PDF.' },
      { status: 500 }
    );
  }
}