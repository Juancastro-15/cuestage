import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { getGroupMemberRole } from '@/lib/group-auth';
import { hasGroupPermission } from '@/lib/group-permissions';

const inviteSchema = z.object({
  identifier: z.string().trim().min(2).max(160),
  role: z.enum(['administrador', 'editor', 'programador', 'miembro']).default('miembro'),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;
    const actorRole = await getGroupMemberRole(groupId, user.id);
    if (!actorRole || !hasGroupPermission(actorRole, 'invite_members')) {
      return NextResponse.json(
        { error: 'No tienes permiso para ver invitaciones' },
        { status: 403 }
      );
    }

    const invitations = await sql`
      SELECT id, identifier, role, status, created_at
      FROM group_invitations
      WHERE group_id = ${groupId} AND status = 'pending'
      ORDER BY created_at DESC
    `;

    return NextResponse.json({ invitations });
  } catch (error) {
    console.error('GET /api/groups/[groupId]/invitations:', error);
    return NextResponse.json({ error: 'No se pudieron cargar las invitaciones' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;
    const actorRole = await getGroupMemberRole(groupId, user.id);
    if (!actorRole || !hasGroupPermission(actorRole, 'invite_members')) {
      return NextResponse.json(
        { error: 'No tienes permiso para invitar miembros' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
    }

    if (parsed.data.role === 'administrador' && !hasGroupPermission(actorRole, 'assign_admin')) {
      return NextResponse.json(
        { error: 'Solo el Propietario o Administrador puede asignar Administrador' },
        { status: 403 }
      );
    }

    const cleanId = parsed.data.identifier.replace(/^@/, '').trim().toLowerCase();
    const [targetUser] = await sql`
      SELECT id, name, email, username, phone, avatar_url
      FROM users
      WHERE LOWER(email) = ${cleanId} OR LOWER(username) = ${cleanId}
      LIMIT 1
    `;

    if (!targetUser) {
      const [invitation] = await sql`
        INSERT INTO group_invitations (group_id, invited_by, identifier, role, status)
        VALUES (${groupId}, ${user.id}, ${cleanId}, ${parsed.data.role}, 'pending')
        ON CONFLICT (group_id, LOWER(identifier), status) DO UPDATE
          SET role = EXCLUDED.role, invited_by = EXCLUDED.invited_by
        RETURNING id, identifier, role, status, created_at
      `;

      return NextResponse.json(
        {
          invited: true,
          pending: true,
          invitation,
          message: 'Invitación registrada. Se aplicará cuando el usuario cree o vincule su cuenta.',
        },
        { status: 202 }
      );
    }

    const [existing] = await sql`
      SELECT user_id FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${targetUser.id}
      LIMIT 1
    `;
    if (existing) {
      return NextResponse.json({ error: 'Ya pertenece al grupo' }, { status: 409 });
    }

    const inserted = await sql`
      INSERT INTO group_members (group_id, user_id, role)
      VALUES (${groupId}, ${targetUser.id}, ${parsed.data.role})
      ON CONFLICT (group_id, user_id) DO NOTHING
      RETURNING user_id
    `;
    if (inserted.length === 0) {
      return NextResponse.json({ error: 'Ya pertenece al grupo' }, { status: 409 });
    }

    const identifiers = [
      targetUser.email ? String(targetUser.email).toLowerCase() : '',
      targetUser.username ? String(targetUser.username).toLowerCase() : '',
    ].filter(Boolean);

    if (identifiers.length > 0) {
      await sql`
        UPDATE group_invitations
        SET status = 'accepted'
        WHERE group_id = ${groupId}
          AND status = 'pending'
          AND LOWER(identifier) = ANY(${identifiers})
      `;
    }

    return NextResponse.json(
      {
        invited: true,
        pending: false,
        member: {
          user_id: String(targetUser.id),
          name: String(targetUser.name),
          email: String(targetUser.email),
          username: targetUser.username ? String(targetUser.username) : null,
          phone: targetUser.phone ? String(targetUser.phone) : null,
          avatar_url: targetUser.avatar_url ? String(targetUser.avatar_url) : null,
          role: parsed.data.role,
          joined_at: new Date().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/groups/[groupId]/invitations:', error);
    return NextResponse.json({ error: 'No se pudo invitar al miembro' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { groupId } = await context.params;
    const actorRole = await getGroupMemberRole(groupId, user.id);
    if (!actorRole || !hasGroupPermission(actorRole, 'invite_members')) {
      return NextResponse.json(
        { error: 'No tienes permiso para revocar invitaciones' },
        { status: 403 }
      );
    }

    const invitationId = request.nextUrl.searchParams.get('invitationId');
    if (!invitationId) {
      return NextResponse.json({ error: 'Falta invitationId' }, { status: 400 });
    }

    const [revoked] = await sql`
      UPDATE group_invitations
      SET status = 'revoked'
      WHERE id = ${invitationId} AND group_id = ${groupId} AND status = 'pending'
      RETURNING id
    `;

    if (!revoked) {
      return NextResponse.json({ error: 'Invitación no encontrada' }, { status: 404 });
    }

    return NextResponse.json({ revokedId: String(revoked.id) });
  } catch (error) {
    console.error('DELETE /api/groups/[groupId]/invitations:', error);
    return NextResponse.json({ error: 'No se pudo revocar la invitación' }, { status: 500 });
  }
}