import { inArray } from 'drizzle-orm';
import type { Database } from './client.js';
import { permissions, rolePermissions, roles } from './schema/index.js';

export const SYSTEM_ROLES = [
  {
    key: 'CUSTOMER',
    name: 'Customer',
    description: 'Requests repairs, approves quotes, tracks bookings',
  },
  {
    key: 'TECHNICIAN',
    name: 'Technician',
    description: 'Independent or affiliated service professional',
  },
  {
    key: 'PROVIDER_MANAGER',
    name: 'Provider Manager',
    description: 'Authorized operator managing an organization and its staff',
  },
  { key: 'MODERATOR', name: 'Moderator', description: 'Trust, safety, and content reviewer' },
  {
    key: 'SUPPORT_AGENT',
    name: 'Support Agent',
    description: 'Customer support and ticket handler',
  },
  { key: 'ADMIN', name: 'Admin', description: 'Platform operational administrator' },
  {
    key: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Privileged platform governance and role administrator',
  },
] as const;

export const SYSTEM_PERMISSIONS = [
  {
    key: 'catalogue:read:public',
    description: 'Read public service catalogue and approved profiles',
  },
  { key: 'repair_request:create', description: 'Create and submit repair requests' },
  { key: 'repair_request:read', description: 'Read authorized repair requests' },
  { key: 'quotation:create', description: 'Create and submit repair quotations' },
  { key: 'quotation:respond', description: 'Accept, reject, or request revision on quotations' },
  { key: 'booking:accept', description: 'Accept or assign eligible bookings' },
  { key: 'booking:execute', description: 'Start and submit completion for assigned jobs' },
  { key: 'booking:cancel', description: 'Cancel authorized bookings subject to policy' },
  {
    key: 'organization:manage',
    description: 'Manage own organization profile, staff, and services',
  },
  {
    key: 'technician:verify',
    description: 'Review and decide technician verification submissions',
  },
  { key: 'dispute:resolve', description: 'Investigate and resolve booking disputes' },
  { key: 'audit_log:read', description: 'Read scoped audit log records' },
  { key: 'user:manage:status', description: 'Update user account status with audit reason' },
  { key: 'role:assign', description: 'Assign roles to platform users' },
  {
    key: 'admin:dashboard:read',
    description: 'View administrative operations dashboard and queues',
  },
] as const;

export const ROLE_PERMISSION_MAP: Record<string, ReadonlyArray<string>> = {
  CUSTOMER: [
    'catalogue:read:public',
    'repair_request:create',
    'repair_request:read',
    'quotation:respond',
    'booking:cancel',
  ],
  TECHNICIAN: [
    'catalogue:read:public',
    'repair_request:read',
    'quotation:create',
    'booking:accept',
    'booking:execute',
    'booking:cancel',
    'audit_log:read',
  ],
  PROVIDER_MANAGER: [
    'catalogue:read:public',
    'repair_request:read',
    'quotation:create',
    'booking:accept',
    'booking:cancel',
    'organization:manage',
    'audit_log:read',
  ],
  MODERATOR: [
    'catalogue:read:public',
    'repair_request:read',
    'technician:verify',
    'dispute:resolve',
    'audit_log:read',
    'admin:dashboard:read',
  ],
  SUPPORT_AGENT: [
    'catalogue:read:public',
    'repair_request:create',
    'repair_request:read',
    'dispute:resolve',
    'audit_log:read',
    'admin:dashboard:read',
  ],
  ADMIN: [
    'catalogue:read:public',
    'repair_request:create',
    'repair_request:read',
    'booking:cancel',
    'organization:manage',
    'technician:verify',
    'dispute:resolve',
    'audit_log:read',
    'user:manage:status',
    'role:assign',
    'admin:dashboard:read',
  ],
  SUPER_ADMIN: SYSTEM_PERMISSIONS.map((p) => p.key),
};

export async function seedRbacCatalog(db: Database): Promise<void> {
  await db
    .insert(roles)
    .values(SYSTEM_ROLES.map((r) => ({ ...r, isSystem: true })))
    .onConflictDoNothing({ target: roles.key });

  await db
    .insert(permissions)
    .values(SYSTEM_PERMISSIONS.map((p) => ({ ...p })))
    .onConflictDoNothing({ target: permissions.key });

  const allRoles = await db
    .select()
    .from(roles)
    .where(
      inArray(
        roles.key,
        SYSTEM_ROLES.map((r) => r.key),
      ),
    );
  const allPermissions = await db
    .select()
    .from(permissions)
    .where(
      inArray(
        permissions.key,
        SYSTEM_PERMISSIONS.map((p) => p.key),
      ),
    );

  const roleByKey = new Map(allRoles.map((r) => [r.key, r.id]));
  const permByKey = new Map(allPermissions.map((p) => [p.key, p.id]));

  const mappings: Array<{ roleId: string; permissionId: string }> = [];
  for (const [roleKey, permKeys] of Object.entries(ROLE_PERMISSION_MAP)) {
    const roleId = roleByKey.get(roleKey);
    if (!roleId) continue;
    for (const permKey of permKeys) {
      const permissionId = permByKey.get(permKey);
      if (permissionId) {
        mappings.push({ roleId, permissionId });
      }
    }
  }

  if (mappings.length > 0) {
    await db.insert(rolePermissions).values(mappings).onConflictDoNothing();
  }
}
