import { NextResponse } from 'next/server';
import { sql } from '@/db/client';

export async function GET() {
  try {
    const [row] = await sql`SELECT NOW() AS db_time`;
    return NextResponse.json({
      app: 'CueStage',
      status: 'ok',
      db_time: row.db_time,
    });
  } catch (error) {
    console.error('GET /api/health:', error);
    return NextResponse.json(
      { app: 'CueStage', status: 'error', message: 'Sin conexión a Neon' },
      { status: 500 }
    );
  }
}