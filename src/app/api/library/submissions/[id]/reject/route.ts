import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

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
      return NextResponse.json({ error: 'Sin permisos de revisión' }, { status: 403 });
    }

    const { id } = await context.params;
    if (!id?.trim()) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    let notes: string | null = null;
    try {
      const body = await request.json();
      if (typeof body?.notes === 'string' && body.notes.trim()) {
        notes = body.notes.trim().slice(0, 500);
      }
    } catch {
      // body opcional
    }

    const [existing] = await sql`
      SELECT id, status FROM global_song_submissions
      WHERE id = ${id}
      LIMIT 1
    `;
    if (!existing) {
      return NextResponse.json({ error: 'Solicitud no encontrada' }, { status: 404 });
    }
    if (existing.status !== 'pending') {
      return NextResponse.json(
        { error: `La solicitud ya fue procesada (${existing.status})` },
        { status: 409 }
      );
    }

    const [updated] = await sql`
      UPDATE global_song_submissions
      SET
        status = 'rejected',
        review_notes = COALESCE(${notes}, review_notes),
        reviewed_by = ${user.id},
        reviewed_at = NOW()
      WHERE id = ${id}
        AND status = 'pending'
      RETURNING id, status, review_notes, reviewed_at
    `;

    if (!updated) {
      return NextResponse.json(
        { error: 'Conflicto al rechazar la solicitud' },
        { status: 409 }
      );
    }

    return NextResponse.json({ rejected: true, submission: updated });
  } catch (error) {
    console.error('POST /api/library/submissions/[id]/reject:', error);
    return NextResponse.json(
      { error: 'No se pudo rechazar la solicitud' },
      { status: 500 }
    );
  }
}