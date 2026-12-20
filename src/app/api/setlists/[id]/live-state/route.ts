import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db'; // <- usa el mismo helper de tus otros endpoints

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  const rows = await sql`
    SELECT live_song_index, live_key_override, live_updated_at
    FROM setlists
    WHERE id = ${id}
    LIMIT 1
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ error: 'Setlist no encontrado' }, { status: 404 });
  }

  const row = rows[0];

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
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));

  const activeIndex = Number.isFinite(Number(body.activeIndex))
    ? Math.max(0, Number(body.activeIndex))
    : 0;

  const liveKeyOverride =
    typeof body.liveKeyOverride === 'string' && body.liveKeyOverride.trim()
      ? body.liveKeyOverride.trim()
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
}