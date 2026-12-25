import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

const patchSongSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  artist: z.string().trim().max(140).nullable().optional(),
  original_key: z.string().trim().min(1).max(10).optional(),
  bpm: z.number().int().min(1).max(299).nullable().optional(),
  content_chordpro: z.string().min(1).optional(),
  general_notes: z.string().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await context.params;
    const [current] = await sql`
      SELECT *
      FROM songs
      WHERE id = ${id}
      LIMIT 1
    `;
    if (!current) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    if (current.group_id) {
      const role = await getGroupMemberRole(String(current.group_id), user.id);
      if (!role || !hasGroupPermission(role, 'add_edit_song')) {
        return NextResponse.json(
          { error: 'No tienes permiso para editar canciones' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = patchSongSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [updated] = await sql`
      UPDATE songs
      SET
        title = ${d.title ?? current.title},
        artist = ${d.artist !== undefined ? d.artist : current.artist},
        original_key = ${d.original_key ?? current.original_key},
        bpm = ${d.bpm !== undefined ? d.bpm : current.bpm},
        content_chordpro = ${d.content_chordpro ?? current.content_chordpro},
        general_notes = ${d.general_notes !== undefined ? d.general_notes : current.general_notes}
      WHERE id = ${id}
      RETURNING *
    `;

    return NextResponse.json({ song: updated });
  } catch (error) {
    console.error('PATCH /api/songs/[id]:', error);
    return NextResponse.json({ error: 'Error al actualizar la canción' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await context.params;
    const [current] = await sql`
      SELECT id, group_id
      FROM songs
      WHERE id = ${id}
      LIMIT 1
    `;
    if (!current) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    if (current.group_id) {
      const role = await getGroupMemberRole(String(current.group_id), user.id);
      if (!role || !hasGroupPermission(role, 'delete_song')) {
        return NextResponse.json(
          { error: 'No tienes permiso para eliminar canciones' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    await sql`DELETE FROM setlist_items WHERE song_id = ${id}`;
    const [deleted] = await sql`
      DELETE FROM songs
      WHERE id = ${id}
      RETURNING id
    `;
    if (!deleted) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (error) {
    console.error('DELETE /api/songs/[id]:', error);
    return NextResponse.json({ error: 'Error al eliminar la canción' }, { status: 500 });
  }
}