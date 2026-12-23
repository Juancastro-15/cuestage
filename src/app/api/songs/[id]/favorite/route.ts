import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const uuidSchema = z.string().uuid();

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
    if (!uuidSchema.safeParse(songId).success) {
      return NextResponse.json({ error: 'ID de canción inválido' }, { status: 400 });
    }

    const [access] = await sql`
      SELECT s.id
      FROM songs s
      JOIN group_members gm ON gm.group_id::text = s.group_id::text
      WHERE s.id::text = ${songId}::text AND gm.user_id::text = ${user.id}::text
      LIMIT 1
    `;
    if (!access) {
      return NextResponse.json({ error: 'Canción no encontrada' }, { status: 404 });
    }

    const [existing] = await sql`
      SELECT 1
      FROM song_favorites
      WHERE user_id::text = ${user.id}::text AND song_id::text = ${songId}::text
      LIMIT 1
    `;

    if (existing) {
      await sql`
        DELETE FROM song_favorites
        WHERE user_id::text = ${user.id}::text AND song_id::text = ${songId}::text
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