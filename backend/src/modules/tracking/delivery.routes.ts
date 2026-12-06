import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { ADMIN_ROLES, USER_ROLES } from '@tankerseva/shared-constants';
import { verifyDeliveryOtpSchema } from '@tankerseva/shared-schemas';
import { authenticate, requireRoles, type AuthenticatedRequest } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { BookingModel } from '../bookings/booking.model.js';
import { serializeBooking } from '../bookings/booking.service.js';
import { DeliveryTrackingModel } from './deliveryTracking.model.js';
import {
  recordGpsPing,
  startDeliveryTrip,
  updateActiveDeliveryStatus,
  verifyDeliveryOtpAndComplete,
} from './delivery.service.js';

export const deliveryRouter = Router();

deliveryRouter.post(
  '/deliveries/:bookingItemId/start',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF, USER_ROLES.DRIVER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const estMins = typeof req.body?.estimatedArrivalMinutes === 'number' ? req.body.estimatedArrivalMinutes : undefined;
      const item = await startDeliveryTrip(String(req.params.bookingItemId), req.actor!, estMins);
      sendSuccess(res, item, 'Trip started');
    } catch (err) {
      next(err);
    }
  }
);

deliveryRouter.patch(
  '/deliveries/:bookingItemId/status',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF, USER_ROLES.DRIVER),
  validateBody(z.object({ status: z.enum(['APPROACHING', 'ARRIVED']) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await updateActiveDeliveryStatus(
        String(req.params.bookingItemId),
        req.body.status,
        req.actor!
      );
      sendSuccess(res, item, 'Delivery status updated');
    } catch (err) {
      next(err);
    }
  }
);

deliveryRouter.post(
  '/deliveries/:bookingItemId/verify-otp',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF, USER_ROLES.DRIVER),
  validateBody(verifyDeliveryOtpSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await verifyDeliveryOtpAndComplete({
        bookingItemId: String(req.params.bookingItemId),
        otp: req.body.otp,
        location: req.body.location,
        photoFileKey: req.body.photoFileKey,
        notes: req.body.notes,
        directCollection: req.body.directCollection,
        actor: req.actor!,
      });
      sendSuccess(res, item, 'Delivery verified and completed');
    } catch (err) {
      next(err);
    }
  }
);

const pingSchema = z.object({
  coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  heading: z.number().min(0).max(360).optional(),
  speedKmh: z.number().min(0).max(160).optional(),
});

deliveryRouter.post(
  '/tracking/:bookingItemId/ping',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF, USER_ROLES.DRIVER),
  validateBody(pingSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const point = await recordGpsPing({
        bookingItemId: String(req.params.bookingItemId),
        actor: req.actor!,
        coordinates: req.body.coordinates,
        heading: req.body.heading,
        speedKmh: req.body.speedKmh,
      });
      sendSuccess(res, { recorded: true, etaMinutes: point.etaMinutes });
    } catch (err) {
      next(err);
    }
  }
);

deliveryRouter.get(
  '/tracking/:bookingId',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await BookingModel.findById(req.params.bookingId);
      if (!booking) throw new NotFoundError('Booking');

      const actor = req.actor!;
      if (actor.role === USER_ROLES.CUSTOMER && String(booking.customerId) !== actor.userId) {
        throw new ForbiddenError('Unauthorized tracking access');
      }
      if (
        !ADMIN_ROLES.includes(actor.role) &&
        actor.role !== USER_ROLES.CUSTOMER &&
        actor.role !== USER_ROLES.SUPPLIER_OWNER &&
        actor.role !== USER_ROLES.DRIVER
      ) {
        throw new ForbiddenError('Unauthorized tracking access');
      }

      const serialized = await serializeBooking(booking, actor);
      const itemRecords = await Promise.all(
        serialized.items.map(async (item) => {
          const history = await DeliveryTrackingModel.find({ bookingItemId: item.id })
            .sort({ recordedAt: -1 })
            .limit(50)
            .lean();
          return {
            item,
            latestPoint: history[0]
              ? {
                  bookingId: String(history[0].bookingId),
                  bookingItemId: String(history[0].bookingItemId),
                  location: history[0].location,
                  heading: history[0].heading,
                  speedKmh: history[0].speedKmh,
                  etaMinutes: history[0].etaMinutes,
                  recordedAt: history[0].recordedAt.toISOString(),
                }
              : undefined,
            history: history.map((h) => ({
              bookingId: String(h.bookingId),
              bookingItemId: String(h.bookingItemId),
              location: h.location,
              heading: h.heading,
              speedKmh: h.speedKmh,
              etaMinutes: h.etaMinutes,
              recordedAt: h.recordedAt.toISOString(),
            })),
          };
        })
      );

      sendSuccess(res, { bookingCode: booking.bookingCode, status: booking.status, items: itemRecords });
    } catch (err) {
      next(err);
    }
  }
);
