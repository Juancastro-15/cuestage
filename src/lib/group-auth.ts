import { sql } from '@/db/client';
import {
  hasGroupPermission,
  normalizeGroupRole,
  type GroupRole,
  type PermissionKey,
} from '@/lib/group-permissions';

export async function getGroupMemberRole(
  groupId: string,
  userId: string
): Promise<GroupRole | null> {
  const [row] = await sql`
    SELECT role
    FROM group_members
    WHERE group_id = ${groupId} AND user_id = ${userId}
    LIMIT 1
  `;
  if (!row) return null;
  return normalizeGroupRole(String(row.role));
}

export async function assertGroupPermission(
  groupId: string,
  userId: string,
  permission: PermissionKey
): Promise<{ ok: true; role: GroupRole } | { ok: false; status: 403; error: string }> {
  const role = await getGroupMemberRole(groupId, userId);
  if (!role) {
    return { ok: false, status: 403, error: 'No perteneces a este grupo' };
  }
  if (!hasGroupPermission(role, permission)) {
    return { ok: false, status: 403, error: 'No tienes permiso para realizar esta acción' };
  }
  return { ok: true, role };
}

export async function acceptPendingInvitationsForUser(params: {
  userId: string;
  email: string;
  username?: string | null;
}): Promise<number> {
  const identifiers = [params.email.trim().toLowerCase()];
  if (params.username?.trim()) {
    identifiers.push(params.username.trim().replace(/^@/, '').toLowerCase());
  }

  const pending = await sql`
    SELECT id, group_id, role
    FROM group_invitations
    WHERE status = 'pending'
      AND LOWER(identifier) = ANY(${identifiers})
  `;

  let acceptedCount = 0;

  for (const inv of pending) {
    const groupId = String(inv.group_id);
    const role = normalizeGroupRole(String(inv.role));

    const [existing] = await sql`
      SELECT user_id
      FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${params.userId}
      LIMIT 1
    `;

    if (!existing) {
      await sql`
        INSERT INTO group_members (group_id, user_id, role)
        VALUES (${groupId}, ${params.userId}, ${role})
      `;
    }

    await sql`
      UPDATE group_invitations
      SET status = 'accepted'
      WHERE id = ${inv.id}
    `;
    acceptedCount += 1;
  }

  return acceptedCount;
}