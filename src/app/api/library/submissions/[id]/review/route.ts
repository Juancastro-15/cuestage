import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

const reviewSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reviewNotes: z.string().max(400).nullable().optional(),
});

function slugifyGlobalId(title: string, id: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `global-${base || 'song'}-${id.slice(-8)}`;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    if (!isLibraryReviewer(user.email)) {
      return NextResponse.json({ error: 'Sin permisos de moderación' }, { status: 403 });
    }

    const { id } = await context.params;
    const submissionId = id?.trim();
    if (!submissionId) {
      return NextResponse.json({ error: 'ID de aporte inválido' }, { status: 400 });
    }

    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [sub] = await sql`
      SELECT * FROM global_song_submissions
      WHERE id = ${submissionId}
      LIMIT 1
    `;
    if (!sub) {
      return NextResponse.json({ error: 'Aporte no encontrado' }, { status: 404 });
    }
    if (sub.status !== 'pending') {
      return NextResponse.json(
        { error: `El aporte ya fue procesado (${sub.status})` },
        { status: 409 }
      );
    }

    const { decision, reviewNotes } = parsed.data;
    let publishedGlobalSongId: string | null = null;

    if (decision === 'approved') {
      publishedGlobalSongId = slugifyGlobalId(sub.title, sub.id);

      await sql`
        INSERT INTO global_songs (
          id, title, artist, original_key, bpm, time_signature, tags, content_chordpro, general_notes
        )
        VALUES (
          ${publishedGlobalSongId},
          ${sub.title},
          ${sub.artist ?? null},
          ${sub.original_key},
          ${sub.bpm ?? null},
          ${sub.time_signature ?? '4/4'},
          ${sub.tags ?? []},
          ${sub.content_chordpro},
          ${sub.general_notes ?? null}
        )
        ON CONFLICT (id) DO NOTHING
      `;

      if (sub.source_song_id) {
        await sql`
          UPDATE songs
          SET source_global_song_id = COALESCE(source_global_song_id, ${publishedGlobalSongId})
          WHERE id = ${sub.source_song_id}
        `;
      }
    }

    const [updated] = await sql`
      UPDATE global_song_submissions
      SET
        status = ${decision},
        review_notes = ${reviewNotes ?? null},
        published_global_song_id = ${publishedGlobalSongId},
        reviewed_at = now(),
        reviewed_by = ${user.id}
      WHERE id = ${submissionId}
        AND status = 'pending'
      RETURNING *
    `;

    if (!updated) {
      return NextResponse.json(
        { error: 'El aporte ya fue procesado por otro revisor' },
        { status: 409 }
      );
    }

    return NextResponse.json({ submission: updated, globalSongId: publishedGlobalSongId });
  } catch (error) {
    console.error('POST /api/library/submissions/[id]/review:', error);
    return NextResponse.json(
      { error: 'No se pudo revisar el aporte' },
      { status: 500 }
    );
  }
}