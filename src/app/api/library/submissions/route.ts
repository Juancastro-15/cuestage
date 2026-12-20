import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

const ALLOWED_STATUSES = new Set(['pending', 'approved', 'rejected', 'all']);

const createSubmissionSchema = z.object({
  groupId: z.string().min(1),
  songId: z.string().min(1),
  tags: z.array(z.string().trim().min(1).max(30)).max(8).optional(),
});

function normalizeTags(tags?: string[]): string[] {
  if (!tags?.length) return [];
  return Array.from(
    new Set(
      tags
        .map((t) => t.toLowerCase().replace(/[^a-z0-9_-]/g, ''))
        .filter(Boolean)
    )
  );
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { groupId, songId, tags } = parsed.data;

    const [membership] = await sql`
      SELECT role FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${user.id}
      LIMIT 1
    `;
    if (!membership || membership.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede proponer canciones a la biblioteca global' },
        { status: 403 }
      );
    }

    const [song] = await sql`
      SELECT * FROM songs
      WHERE id = ${songId} AND group_id = ${groupId}
      LIMIT 1
    `;
    if (!song) {
      return NextResponse.json(
        { error: 'Canción no encontrada en el grupo' },
        { status: 404 }
      );
    }

    if (song.source_global_song_id) {
      return NextResponse.json(
        { error: 'Esta canción ya proviene de la biblioteca global' },
        { status: 409 }
      );
    }

    const [existingPending] = await sql`
      SELECT id, status FROM global_song_submissions
      WHERE source_group_id = ${groupId}
        AND source_song_id = ${songId}
        AND status = 'pending'
      LIMIT 1
    `;
    if (existingPending) {
      return NextResponse.json(
        { error: 'Esta canción ya tiene un aporte pendiente de revisión' },
        { status: 409 }
      );
    }

    const submissionId = `sub-${crypto.randomUUID()}`;
    const normalizedTags = normalizeTags(tags);

    const [submission] = await sql`
      INSERT INTO global_song_submissions (
        id,
        source_group_id,
        source_song_id,
        submitted_by,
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
        ${submissionId},
        ${groupId},
        ${song.id},
        ${user.id},
        ${song.title},
        ${song.artist ?? null},
        ${song.original_key},
        ${song.bpm ?? null},
        ${song.time_signature ?? '4/4'},
        ${normalizedTags},
        ${song.content_chordpro},
        ${song.general_notes ?? null}
      )
      RETURNING *
    `;

    return NextResponse.json({ submission }, { status: 201 });
  } catch (error) {
    console.error('POST /api/library/submissions:', error);
    return NextResponse.json(
      { error: 'No se pudo enviar el aporte' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const groupId = request.nextUrl.searchParams.get('groupId')?.trim() || null;
    const rawStatus = (request.nextUrl.searchParams.get('status') || 'pending')
      .trim()
      .toLowerCase();
    const status = ALLOWED_STATUSES.has(rawStatus) ? rawStatus : 'pending';
    const reviewer = isLibraryReviewer(user.email);

    if (groupId) {
      const [membership] = await sql`
        SELECT role FROM group_members
        WHERE group_id = ${groupId} AND user_id = ${user.id}
        LIMIT 1
      `;
      if (!membership && !reviewer) {
        return NextResponse.json({ error: 'Sin acceso a este grupo' }, { status: 403 });
      }

      const submissions =
        status === 'all'
          ? await sql`
              SELECT * FROM global_song_submissions
              WHERE source_group_id = ${groupId}
              ORDER BY created_at DESC
            `
          : await sql`
              SELECT * FROM global_song_submissions
              WHERE source_group_id = ${groupId}
                AND status = ${status}
              ORDER BY created_at DESC
            `;

      return NextResponse.json({ submissions });
    }

    if (!reviewer) {
      return NextResponse.json(
        { error: 'Solo los revisores autorizados pueden consultar la cola global' },
        { status: 403 }
      );
    }

    const submissions =
      status === 'all'
        ? await sql`
            SELECT * FROM global_song_submissions
            ORDER BY created_at DESC
          `
        : await sql`
            SELECT * FROM global_song_submissions
            WHERE status = ${status}
            ORDER BY created_at DESC
          `;

    return NextResponse.json({ submissions });
  } catch (error) {
    console.error('GET /api/library/submissions:', error);
    return NextResponse.json(
      { error: 'No se pudieron consultar los aportes' },
      { status: 500 }
    );
  }
}