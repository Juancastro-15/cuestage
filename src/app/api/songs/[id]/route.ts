import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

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
    const [access] = await sql`
      SELECT so.id, gm.role
      FROM songs so
      JOIN group_members gm ON gm.group_id = so.group_id
      WHERE so.id = ${id} AND gm.user_id = ${user.id}
      LIMIT 1
    `;
    if (!access) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }
    if (access.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede editar canciones' },
        { status: 403 }
      );
    }

    const [current] = await sql`
      SELECT *
      FROM songs
      WHERE id = ${id}
      LIMIT 1
    `;
    if (!current) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim()
        : current.title;
    const artist = body.artist !== undefined ? body.artist : current.artist;
    const originalKey =
      typeof body.original_key === 'string' && body.original_key.trim()
        ? body.original_key.trim()
        : current.original_key;
    const bpm = body.bpm !== undefined ? body.bpm : current.bpm;
    const contentChordpro =
      typeof body.content_chordpro === 'string' && body.content_chordpro.trim()
        ? body.content_chordpro
        : current.content_chordpro;

    const [updated] = await sql`
      UPDATE songs
      SET
        title = ${title},
        artist = ${artist},
        original_key = ${originalKey},
        bpm = ${bpm},
        content_chordpro = ${contentChordpro}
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
    const [access] = await sql`
      SELECT so.id, gm.role
      FROM songs so
      JOIN group_members gm ON gm.group_id = so.group_id
      WHERE so.id = ${id} AND gm.user_id = ${user.id}
      LIMIT 1
    `;
    if (!access) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }
    if (access.role !== 'director') {
      return NextResponse.json(
        { error: 'Solo un director puede eliminar canciones' },
        { status: 403 }
      );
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