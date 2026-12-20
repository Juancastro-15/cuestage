import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

function normalizeSlug(title: string, artist?: string | null): string {
  const base = `${title}-${artist ?? ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'song'}-${crypto.randomUUID().slice(0, 6)}`;
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (!isLibraryReviewer(user.email)) {
      return NextResponse.json({ error: 'Sin permisos de revisión' }, { status: 403 });
    }

    const { id } = await context.params;
    const [submission] = await sql`
      SELECT * FROM global_song_submissions
      WHERE id = ${id}
      LIMIT 1
    `;

    if (!submission) {
      return NextResponse.json({ error: 'Solicitud no encontrada' }, { status: 404 });
    }
    if (submission.status !== 'pending') {
      return NextResponse.json(
        { error: `La solicitud ya fue procesada (${submission.status})` },
        { status: 409 }
      );
    }

    const globalSongId = `gs-${crypto.randomUUID()}`;
    const slug = normalizeSlug(submission.title, submission.artist);

    // Ajusta columnas si tu global_songs tiene nombres distintos (ej. content_chordpro vs chordpro)
    const [globalSong] = await sql`
      INSERT INTO global_songs (
        id,
        slug,
        title,
        artist,
        original_key,
        bpm,
        time_signature,
        tags,
        content_chordpro,
        general_notes
      )
      VALUES (
        ${globalSongId},
        ${slug},
        ${submission.title},
        ${submission.artist ?? null},
        ${submission.original_key},
        ${submission.bpm ?? null},
        ${submission.time_signature ?? '4/4'},
        ${submission.tags ?? []},
        ${submission.content_chordpro},
        ${submission.general_notes ?? null}
      )
      RETURNING id, slug, title
    `;

    const [updated] = await sql`
      UPDATE global_song_submissions
      SET
        status = 'approved',
        reviewed_by = ${user.id},
        reviewed_at = NOW(),
        approved_global_song_id = ${globalSong.id}
      WHERE id = ${id}
        AND status = 'pending'
      RETURNING *
    `;

    if (!updated) {
      return NextResponse.json(
        { error: 'Conflicto al aprobar la solicitud' },
        { status: 409 }
      );
    }

    return NextResponse.json({
      approved: true,
      submission: updated,
      globalSong,
    });
  } catch (error) {
    console.error('POST /api/library/submissions/[id]/approve:', error);
    return NextResponse.json(
      { error: 'No se pudo aprobar la solicitud' },
      { status: 500 }
    );
  }
}