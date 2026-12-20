import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';

const liveStateSchema = z.object({
  activeIndex: z.number().int().min(0).max(500).optional(),
  liveKeyOverride: z.string().trim().max(16).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id } = await context.params;

    const rows = await sql`
      SELECT
        s.id,
        s.group_id,
        s.live_song_index,
        s.live_key_override,
        s.live_updated_at
      FROM setlists s
      WHERE s.id = ${id}
      LIMIT 1
    `;

    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }

    const row = rows[0];

    if (row.group_id) {
      const [membership] = await sql`
        SELECT role
        FROM group_members
        WHERE group_id = ${row.group_id} AND user_id = ${user.id}
        LIMIT 1
      `;
      if (!membership) {
        return NextResponse.json({ error: 'Sin acceso a este evento' }, { status: 403 });
      }
    }

    return NextResponse.json(
      {
        state: {
          activeIndex: Number(row.live_song_index ?? 0),
          liveKeyOverride: row.live_key_override ?? null,
          updatedAt: Number(row.live_updated_at ?? 0),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/setlists/[id]/live-state:', error);
    return NextResponse.json({ error: 'No se pudo leer el estado en vivo' }, { status: 500 });
  }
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

    const { id } = await context.params;
    const rawBody = await request.json().catch(() => null);
    const parsed = liveStateSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [setlist] = await sql`
      SELECT id, group_id
      FROM setlists
      WHERE id = ${id}
      LIMIT 1
    `;

    if (!setlist) {
      return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
    }

    if (setlist.group_id) {
      const [membership] = await sql`
        SELECT role
        FROM group_members
        WHERE group_id = ${setlist.group_id} AND user_id = ${user.id}
        LIMIT 1
      `;
      if (!membership || membership.role !== 'director') {
        return NextResponse.json(
          { error: 'Solo el director del grupo puede cambiar el estado en vivo' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    const activeIndex = parsed.data.activeIndex ?? 0;
    const liveKeyOverride =
      parsed.data.liveKeyOverride && parsed.data.liveKeyOverride.length > 0
        ? parsed.data.liveKeyOverride
        : null;
    const updatedAt = Date.now();

    await sql`
      UPDATE setlists
      SET
        live_song_index = ${activeIndex},
        live_key_override = ${liveKeyOverride},
        live_updated_at = ${updatedAt}
      WHERE id = ${id}
    `;

    return NextResponse.json(
      {
        state: {
          activeIndex,
          liveKeyOverride,
          updatedAt,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('POST /api/setlists/[id]/live-state:', error);
    return NextResponse.json({ error: 'No se pudo actualizar el estado en vivo' }, { status: 500 });
  }
}