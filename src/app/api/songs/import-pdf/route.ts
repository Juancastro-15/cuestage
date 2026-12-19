import { NextRequest, NextResponse } from 'next/server';
import pdfParse from 'pdf-parse';
import { parsePdfTextToChordPro } from '@/lib/pdf-chordpro';

export const runtime = 'nodejs';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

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
    const parsedPdf = await pdfParse(buffer);
    const song = parsePdfTextToChordPro(parsedPdf.text || '', file.name);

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
  } catch {
    return NextResponse.json(
      { error: 'No se pudo procesar el archivo PDF.' },
      { status: 500 }
    );
  }
}