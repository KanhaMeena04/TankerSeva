import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@tankerseva/shared-constants';
import { objectIdSchema } from '@tankerseva/shared-schemas';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  assertCityScope,
  authenticate,
  requireAdminPermissions,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import {
  dispatchNextSupplierOffer,
  findEligibleSupplierCandidates,
  manualAllocateSupplier,
} from './allocation.service.js';

export const allocationRouter = Router();
allocationRouter.use(authenticate, requireAdminPermissions(PERMISSIONS.BOOKINGS_ALLOCATE));

allocationRouter.get(
  '/candidates/:bookingItemId',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bookingItemId = String(req.params.bookingItemId);
      const item = await BookingItemModel.findById(bookingItemId).lean();
      if (!item) throw new NotFoundError('Booking item');
      assertCityScope(req.actor, String(item.cityId));

      const candidates = await findEligibleSupplierCandidates(bookingItemId);
      sendSuccess(res, candidates);
    } catch (err) {
      next(err);
    }
  }
);

allocationRouter.post(
  '/auto/:bookingItemId',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bookingItemId = String(req.params.bookingItemId);
      const item = await BookingItemModel.findById(bookingItemId).lean();
      if (!item) throw new NotFoundError('Booking item');
      assertCityScope(req.actor, String(item.cityId));

      const result = await dispatchNextSupplierOffer(bookingItemId);
      await recordAuditLog({
        actor: req.actor,
        action: 'AUTO_ALLOCATE_TRIGGERED',
        resourceType: 'BookingItem',
        resourceId: bookingItemId,
        cityId: String(item.cityId),
        afterState: result,
      });
      sendSuccess(res, result, 'Automatic allocation dispatched');
    } catch (err) {
      next(err);
    }
  }
);

const manualAllocateSchema = z.object({
  supplierId: objectIdSchema,
  tankerId: objectIdSchema,
  driverId: objectIdSchema.optional(),
});

allocationRouter.post(
  '/manual/:bookingItemId',
  validateBody(manualAllocateSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bookingItemId = String(req.params.bookingItemId);
      const itemBefore = await BookingItemModel.findById(bookingItemId).lean();
      if (!itemBefore) throw new NotFoundError('Booking item');
      assertCityScope(req.actor, String(itemBefore.cityId));

      const updated = await manualAllocateSupplier({
        bookingItemId,
        supplierId: req.body.supplierId,
        tankerId: req.body.tankerId,
        driverId: req.body.driverId,
        adminUserId: req.actor!.userId,
      });

      await recordAuditLog({
        actor: req.actor,
        action: 'MANUAL_ALLOCATE_SUPPLIER',
        resourceType: 'BookingItem',
        resourceId: bookingItemId,
        cityId: String(itemBefore.cityId),
        beforeState: {
          assignedSupplierId: itemBefore.assignedSupplierId,
          assignedTankerId: itemBefore.assignedTankerId,
        },
        afterState: req.body,
      });

      sendSuccess(res, updated, 'Supplier allocated manually');
    } catch (err) {
      next(err);
    }
  }
);
