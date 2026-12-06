import { Router, type NextFunction, type Request, type Response } from 'express';
import { PERMISSIONS } from '@tankerseva/shared-constants';
import { authenticate, requireAdminPermissions } from '../../middlewares/auth.js';
import { BadRequestError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { getCityAvailableSlots } from './scheduling.service.js';
import { ScheduledSlotConfigModel } from './slotConfig.model.js';

export const schedulingRouter = Router();

schedulingRouter.get('/cities/:cityId/slots', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : '';
    if (!date) throw new BadRequestError('Query parameter date (YYYY-MM-DD) is required');
    const zoneId = typeof req.query.zoneId === 'string' ? req.query.zoneId : undefined;
    const slots = await getCityAvailableSlots(String(req.params.cityId), date, zoneId);
    sendSuccess(res, slots);
  } catch (err) {
    next(err);
  }
});

schedulingRouter.put(
  '/config',
  authenticate,
  requireAdminPermissions(PERMISSIONS.CITIES_WRITE),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { cityId, zoneId, cutoffMinutesBeforeSlot, blackoutDates, slots } = req.body;
      const updated = await ScheduledSlotConfigModel.findOneAndUpdate(
        { cityId, zoneId: zoneId ?? { $exists: false } },
        {
          $set: {
            cityId,
            ...(zoneId ? { zoneId } : {}),
            cutoffMinutesBeforeSlot: cutoffMinutesBeforeSlot ?? 120,
            blackoutDates: blackoutDates ?? [],
            slots,
            isActive: true,
          },
        },
        { upsert: true, new: true }
      );
      sendSuccess(res, updated, 'Slot configuration saved');
    } catch (err) {
      next(err);
    }
  }
);
