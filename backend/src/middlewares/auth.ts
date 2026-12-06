import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  ADMIN_ROLES,
  ROLE_DEFAULT_PERMISSIONS,
  USER_ROLES,
  type Permission,
  type UserRole,
} from '@tankerseva/shared-constants';
import { env } from '../config/env.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { UserModel } from '../modules/users/user.model.js';

export interface AuthenticatedActor {
  userId: string;
  role: UserRole;
  permissions: Permission[];
  assignedCityIds: string[];
  supplierId?: string;
  driverId?: string;
}

export interface AuthenticatedRequest extends Request {
  actor?: AuthenticatedActor;
  correlationId?: string;
}

interface AccessJwtPayload {
  sub: string;
  role: UserRole;
  tokenVersion: number;
}

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessJwtPayload;

    const user = await UserModel.findById(decoded.sub).lean();
    if (!user || user.isDeleted || !user.isActive || user.isBlocked) {
      throw new UnauthorizedError('User account is inactive or blocked');
    }

    if (user.tokenVersion !== decoded.tokenVersion) {
      throw new UnauthorizedError('Session has been revoked');
    }

    const defaultPerms = ROLE_DEFAULT_PERMISSIONS[user.role as UserRole] ?? [];
    const customPerms = (user.customPermissions ?? []) as Permission[];
    const mergedPermissions = Array.from(new Set([...defaultPerms, ...customPerms]));

    req.actor = {
      userId: String(user._id),
      role: user.role as UserRole,
      permissions: mergedPermissions,
      assignedCityIds: (user.assignedCityIds ?? []).map((id) => String(id)),
      supplierId: user.supplierId ? String(user.supplierId) : undefined,
      driverId: user.driverId ? String(user.driverId) : undefined,
    };

    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.actor) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.actor.role)) {
      next(new ForbiddenError('Role is not authorized for this action'));
      return;
    }
    next();
  };
}

export function requireAdminPermissions(...requiredPermissions: Permission[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.actor) {
      next(new UnauthorizedError());
      return;
    }
    if (!ADMIN_ROLES.includes(req.actor.role)) {
      next(new ForbiddenError('Admin access required'));
      return;
    }
    if (req.actor.role === USER_ROLES.SUPER_ADMIN) {
      next();
      return;
    }
    const hasAll = requiredPermissions.every((perm) => req.actor?.permissions.includes(perm));
    if (!hasAll) {
      next(new ForbiddenError('Missing required administrative permission'));
      return;
    }
    next();
  };
}

/**
 * Ensures City Admins can only access records belonging to their assigned cities.
 */
export function assertCityScope(actor: AuthenticatedActor | undefined, targetCityId?: string): void {
  if (!actor) {
    throw new UnauthorizedError();
  }
  if (actor.role === USER_ROLES.CITY_ADMIN) {
    if (!targetCityId || !actor.assignedCityIds.includes(String(targetCityId))) {
      throw new ForbiddenError('City Admin access is restricted to assigned cities');
    }
  }
}
