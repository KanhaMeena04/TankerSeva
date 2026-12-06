import { USER_ROLES, type Permission } from '@tankerseva/shared-constants';
import type { UserDTO } from '@tankerseva/shared-types';

export function hasAdminPermission(user: UserDTO | null, permission: Permission): boolean {
  if (!user) return false;
  if (user.role === USER_ROLES.SUPER_ADMIN) return true;
  return user.permissions.includes(permission);
}
