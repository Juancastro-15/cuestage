import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

const ALLOWED_STATUSES = new Set(['pending', 'approved', 'rejected', 'all']);
const DIRECTOR_ROLES = new Set(['director', 'propietario', 'administrador']);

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

function isDirectAdminPublisher(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return normalized === 'admin@cuestage.com' || isLibraryReviewer(normalized);
}

function getPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  if (typeof err.code === 'string') return err.code;
  if (typeof err.cause?.code === 'string') return err.cause.code;
  return undefined;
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
    const directPublish = isDirectAdminPublisher(user.email);

    const [membership] = await sql`
      SELECT role FROM group_members
      WHERE group_id::text = ${groupId}::text AND user_id::text = ${user.id}::text
      LIMIT 1
    `;
    const memberRole = String(membership?.role ?? '').toLowerCase();
    if (!DIRECTOR_ROLES.has(memberRole) && !directPublish) {
      return NextResponse.json(
        { error: 'Solo un director puede proponer canciones a la biblioteca global' },
        { status: 403 }
      );
    }

    const [song] = await sql`
      SELECT * FROM songs
      WHERE id::text = ${songId}::text AND group_id::text = ${groupId}::text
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

    const [existingActive] = await sql`
      SELECT id, status FROM global_song_submissions
      WHERE source_group_id::text = ${groupId}::text
        AND source_song_id::text = ${songId}::text
        AND status IN ('pending', 'approved')
      LIMIT 1
    `;
    if (existingActive) {
      return NextResponse.json(
        {
          error:
            existingActive.status === 'approved'
              ? 'Esta canción ya fue aprobada en la biblioteca global'
              : 'Esta canción ya tiene un aporte pendiente de revisión',
        },
        { status: 409 }
      );
    }

    const submissionId = `sub-${crypto.randomUUID()}`;
    const normalizedTags = normalizeTags(tags);

    if (directPublish) {
      const normalizedTitle = String(song.title).trim().toLowerCase();
      const normalizedArtist = String(song.artist ?? '').trim().toLowerCase();
      const normalizedKey = String(song.original_key ?? '').trim().toLowerCase();

      const [existingGlobal] = await sql`
        SELECT id, tags FROM global_songs
        WHERE LOWER(TRIM(title)) = ${normalizedTitle}
          AND LOWER(TRIM(COALESCE(artist, ''))) = ${normalizedArtist}
          AND LOWER(TRIM(COALESCE(original_key, ''))) = ${normalizedKey}
        LIMIT 1
      `;

      let globalSongId = existingGlobal?.id ? String(existingGlobal.id) : '';

      if (!globalSongId) {
        const candidateId = `gs-${crypto.randomUUID()}`;
        try {
          const [insertedGlobal] = await sql`
            INSERT INTO global_songs (
              id,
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
              ${candidateId},
              ${song.title},
              ${song.artist ?? null},
              ${song.original_key},
              ${song.bpm ?? null},
              ${song.time_signature ?? '4/4'},
              ${normalizedTags},
              ${song.content_chordpro},
              ${song.general_notes ?? null}
            )
            RETURNING id
          `;
          globalSongId = String(insertedGlobal.id);
        } catch (insertError) {
          if (getPgErrorCode(insertError) === '23505') {
            const [raceGlobal] = await sql`
              SELECT id FROM global_songs
              WHERE LOWER(TRIM(title)) = ${normalizedTitle}
                AND LOWER(TRIM(COALESCE(artist, ''))) = ${normalizedArtist}
                AND LOWER(TRIM(COALESCE(original_key, ''))) = ${normalizedKey}
              LIMIT 1
            `;
            if (raceGlobal?.id) {
              globalSongId = String(raceGlobal.id);
            } else {
              throw insertError;
            }
          } else {
            throw insertError;
          }
        }
      } else if (normalizedTags.length > 0) {
        const currentTags = Array.isArray(existingGlobal?.tags)
          ? (existingGlobal.tags as string[])
          : [];
        const mergedTags = Array.from(new Set([...currentTags, ...normalizedTags]));
        await sql`
          UPDATE global_songs
          SET tags = ${mergedTags}
          WHERE id::text = ${globalSongId}::text
        `;
      }

      await sql`
        UPDATE songs
        SET source_global_song_id = COALESCE(source_global_song_id, ${globalSongId})
        WHERE id::text = ${songId}::text
      `;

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
          general_notes,
          status,
          reviewed_by,
          reviewed_at,
          approved_global_song_id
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
          ${song.general_notes ?? null},
          'approved',
          ${user.id},
          NOW(),
          ${globalSongId}
        )
        RETURNING *
      `;

      return NextResponse.json(
        {
          submission,
          publishedImmediately: true,
          globalSongId,
        },
        { status: 201 }
      );
    }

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

    return NextResponse.json(
      { submission, publishedImmediately: false },
      { status: 201 }
    );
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
        WHERE group_id::text = ${groupId}::text AND user_id::text = ${user.id}::text
        LIMIT 1
      `;
      if (!membership && !reviewer) {
        return NextResponse.json({ error: 'Sin acceso a este grupo' }, { status: 403 });
      }

      const submissions =
        status === 'all'
          ? await sql`
              SELECT * FROM global_song_submissions
              WHERE source_group_id::text = ${groupId}::text
              ORDER BY created_at DESC
            `
          : await sql`
              SELECT * FROM global_song_submissions
              WHERE source_group_id::text = ${groupId}::text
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