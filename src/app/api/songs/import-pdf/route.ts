import { NextRequest, NextResponse } from 'next/server';
import { extractText, getDocumentProxy } from 'unpdf';
import { getSessionUser } from '@/lib/auth';
import { parsePdfTextToChordPro } from '@/lib/pdf-chordpro';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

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
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    const rawText = Array.isArray(text) ? text.join('\n') : (text ?? '');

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
    console.error('[import-pdf] Error procesando PDF con unpdf:', err);
    return NextResponse.json(
      { error: 'No se pudo procesar el archivo PDF.' },
      { status: 500 }
    );
  }
}