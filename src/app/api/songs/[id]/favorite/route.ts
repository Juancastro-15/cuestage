import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id: songId } = await context.params;

    const [access] = await sql`
      SELECT s.id
      FROM songs s
      JOIN group_members gm ON gm.group_id = s.group_id
      WHERE s.id = ${songId} AND gm.user_id = ${user.id}
      LIMIT 1
    `;
    if (!access) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    const [existing] = await sql`
      SELECT 1
      FROM song_favorites
      WHERE user_id = ${user.id} AND song_id = ${songId}
      LIMIT 1
    `;

    if (existing) {
      await sql`
        DELETE FROM song_favorites
        WHERE user_id = ${user.id} AND song_id = ${songId}
      `;
      return NextResponse.json({ songId, isFavorite: false });
    }

    await sql`
      INSERT INTO song_favorites (user_id, song_id)
      VALUES (${user.id}, ${songId})
      ON CONFLICT DO NOTHING
    `;
    return NextResponse.json({ songId, isFavorite: true });
  } catch (error) {
    console.error('POST /api/songs/[id]/favorite:', error);
    return NextResponse.json({ error: 'Error al actualizar favorito' }, { status: 500 });
  }
}