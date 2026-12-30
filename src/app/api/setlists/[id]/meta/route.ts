import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

const slotSchema = z.object({
  id: z.string().min(1).max(80),
  section: z.string().trim().min(1).max(80),
  userId: z.string().nullable().optional(),
});

const putMetaSchema = z.object({
  time: z.string().trim().min(1).max(20).optional(),
  location: z.string().trim().min(1).max(160).optional(),
  status: z.enum(['programado', 'en_vivo', 'finalizado']).optional(),
  reminders: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  rehearsals: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  slots: z.array(slotSchema).max(50).optional(),
  coverUrl: z.string().max(2_000_000).nullable().optional(),
  isDraft: z.boolean().optional(),
});

let tableEnsured = false;

async function ensureMetaTable() {
  if (tableEnsured) return;
  await sql`
    CREATE TABLE IF NOT EXISTS setlist_meta (
      setlist_id UUID PRIMARY KEY REFERENCES setlists(id) ON DELETE CASCADE,
      time TEXT NOT NULL DEFAULT '08:00',
      location TEXT NOT NULL DEFAULT 'Iglesia',
      status TEXT NOT NULL DEFAULT 'programado',
      reminders_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      rehearsals_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      slots_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      cover_url TEXT,
      is_draft BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  tableEnsured = true;
}

async function getSetlistAccess(setlistId: string, userId: string) {
  const [setlist] = await sql`
    SELECT id, group_id
    FROM setlists
    WHERE id = ${setlistId}
    LIMIT 1
  `;
  if (!setlist) return null;

  if (!setlist.group_id) {
    return { setlist, role: null };
  }

  const role = await getGroupMemberRole(String(setlist.group_id), userId);
  return { setlist, role };
}

function formatMetaRow(setlistId: string, row?: Record<string, unknown>) {
  return {
    setlistId,
    time: typeof row?.time === 'string' ? row.time : '08:00',
    location: typeof row?.location === 'string' ? row.location : 'Iglesia',
    status:
      row?.status === 'en_vivo' || row?.status === 'finalizado'
        ? row.status
        : 'programado',
    reminders: Array.isArray(row?.reminders_json) ? row.reminders_json : [],
    rehearsals: Array.isArray(row?.rehearsals_json) ? row.rehearsals_json : [],
    slots: Array.isArray(row?.slots_json) ? row.slots_json : [],
    coverUrl: typeof row?.cover_url === 'string' ? row.cover_url : null,
    isDraft: Boolean(row?.is_draft),
  };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id: setlistId } = await context.params;
    const access = await getSetlistAccess(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Evento no encontrado' }, { status: 404 });
    }

    if (access.setlist.group_id && !access.role) {
      return NextResponse.json({ error: 'Sin acceso al grupo' }, { status: 403 });
    }

    await ensureMetaTable();

    const [row] = await sql`
      SELECT *
      FROM setlist_meta
      WHERE setlist_id = ${setlistId}
      LIMIT 1
    `;

    return NextResponse.json({ meta: formatMetaRow(setlistId, row) });
  } catch (error) {
    console.error('GET /api/setlists/[id]/meta:', error);
    return NextResponse.json(
      { error: 'Error al cargar metadata del evento' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { id: setlistId } = await context.params;
    const access = await getSetlistAccess(setlistId, user.id);
    if (!access) {
      return NextResponse.json({ error: 'Evento no encontrado' }, { status: 404 });
    }

    if (access.setlist.group_id) {
      if (!access.role || !hasGroupPermission(access.role, 'edit_repertoire')) {
        return NextResponse.json(
          { error: 'No tienes permiso para editar este evento' },
          { status: 403 }
        );
      }
    } else if (user.role !== 'director') {
      return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const parsed = putMetaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await ensureMetaTable();

    const [existing] = await sql`
      SELECT *
      FROM setlist_meta
      WHERE setlist_id = ${setlistId}
      LIMIT 1
    `;

    const d = parsed.data;
    const nextTime = d.time ?? (existing?.time as string | undefined) ?? '08:00';
    const nextLocation =
      d.location ?? (existing?.location as string | undefined) ?? 'Iglesia';
    const nextStatus =
      d.status ??
      (existing?.status as 'programado' | 'en_vivo' | 'finalizado' | undefined) ??
      'programado';
    const nextReminders =
      d.reminders ??
      (Array.isArray(existing?.reminders_json) ? existing.reminders_json : []);
    const nextRehearsals =
      d.rehearsals ??
      (Array.isArray(existing?.rehearsals_json) ? existing.rehearsals_json : []);
    const nextSlots =
      d.slots ?? (Array.isArray(existing?.slots_json) ? existing.slots_json : []);
    const nextCoverUrl =
      d.coverUrl !== undefined
        ? d.coverUrl
        : ((existing?.cover_url as string | null | undefined) ?? null);
    const nextIsDraft =
      d.isDraft !== undefined ? d.isDraft : Boolean(existing?.is_draft);

    const [saved] = await sql`
      INSERT INTO setlist_meta (
        setlist_id,
        time,
        location,
        status,
        reminders_json,
        rehearsals_json,
        slots_json,
        cover_url,
        is_draft,
        updated_at
      )
      VALUES (
        ${setlistId},
        ${nextTime},
        ${nextLocation},
        ${nextStatus},
        ${JSON.stringify(nextReminders)}::jsonb,
        ${JSON.stringify(nextRehearsals)}::jsonb,
        ${JSON.stringify(nextSlots)}::jsonb,
        ${nextCoverUrl},
        ${nextIsDraft},
        NOW()
      )
      ON CONFLICT (setlist_id) DO UPDATE SET
        time = EXCLUDED.time,
        location = EXCLUDED.location,
        status = EXCLUDED.status,
        reminders_json = EXCLUDED.reminders_json,
        rehearsals_json = EXCLUDED.rehearsals_json,
        slots_json = EXCLUDED.slots_json,
        cover_url = EXCLUDED.cover_url,
        is_draft = EXCLUDED.is_draft,
        updated_at = NOW()
      RETURNING *
    `;

    return NextResponse.json({ ok: true, meta: formatMetaRow(setlistId, saved) });
  } catch (error) {
    console.error('PUT /api/setlists/[id]/meta:', error);
    return NextResponse.json(
      { error: 'Error al guardar metadata del evento' },
      { status: 500 }
    );
  }
}