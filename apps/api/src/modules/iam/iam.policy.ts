import type { RoleKey } from '@fixloop/contracts';

const PRIVILEGED_ROLES: ReadonlySet<RoleKey> = new Set(['ADMIN', 'SUPER_ADMIN']);

export function canAssignRole(actorRoles: ReadonlyArray<string>, targetRole: RoleKey): boolean {
  if (PRIVILEGED_ROLES.has(targetRole)) {
    return actorRoles.includes('SUPER_ADMIN');
  }
  return actorRoles.includes('ADMIN') || actorRoles.includes('SUPER_ADMIN');
}

export function canManageUserStatus(
  actorUserId: string,
  targetUserId: string,
  actorRoles: ReadonlyArray<string>,
  targetUserRoles: ReadonlyArray<string>,
): boolean {
  if (actorUserId === targetUserId) {
    return false;
  }
  const targetIsPrivileged = targetUserRoles.some((r) => PRIVILEGED_ROLES.has(r as RoleKey));
  if (targetIsPrivileged) {
    return actorRoles.includes('SUPER_ADMIN');
  }
  return actorRoles.includes('ADMIN') || actorRoles.includes('SUPER_ADMIN');
}

export function canRevokeSession(actorUserId: string, sessionOwnerId: string): boolean {
  return actorUserId === sessionOwnerId;
}
