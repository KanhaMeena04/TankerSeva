import { AuditLogModel } from '../modules/admin/auditLog.model.js';
import type { AuthenticatedActor } from './auth.js';

export async function recordAuditLog(params: {
  actor?: AuthenticatedActor;
  actorUserId?: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  cityId?: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  correlationId?: string;
}): Promise<void> {
  const actorUserId = params.actor?.userId ?? params.actorUserId;
  const actorRole = params.actor?.role ?? params.actorRole;
  if (!actorUserId || !actorRole) return;

  await AuditLogModel.create({
    actorUserId,
    actorRole,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    cityId: params.cityId,
    beforeState: params.beforeState,
    afterState: params.afterState,
    correlationId: params.correlationId,
  });
}
