import { ASSIGNMENT_STATUSES } from '@tankerseva/shared-constants';
import { logger } from '../config/logger.js';
import { handleSupplierOfferTimeout } from '../modules/allocations/allocation.service.js';
import { BookingAssignmentModel } from '../modules/allocations/bookingAssignment.model.js';
import { SupplierSubscriptionModel } from '../modules/subscriptions/supplierSubscription.model.js';
import { SupplierDocumentModel } from '../modules/suppliers/supplierDocument.model.js';
import { runDailySettlementBatch } from '../modules/wallets/wallet.service.js';

let intervalHandle: NodeJS.Timeout | null = null;
let lastAutoSettlementDate = '';

export function startBackgroundJobs(): void {
  if (intervalHandle) return;

  intervalHandle = setInterval(async () => {
    try {
      const now = new Date();
      const expiredOffers = await BookingAssignmentModel.find({
        status: ASSIGNMENT_STATUSES.OFFERED,
        expiresAt: { $lte: now },
      })
        .limit(50)
        .lean();

      for (const offer of expiredOffers) {
        await handleSupplierOfferTimeout(String(offer._id));
      }

      await SupplierDocumentModel.updateMany(
        { expiryDate: { $lt: now }, status: 'VERIFIED' },
        { $set: { status: 'EXPIRED' } }
      );

      await SupplierSubscriptionModel.updateMany(
        { graceEndsAt: { $lt: now }, status: { $in: ['ACTIVE', 'GRACE_PERIOD'] } },
        { $set: { status: 'EXPIRED' } }
      );

      // Automated Daily Settlement Batch after 23:00 local time (once per calendar day)
      const todayKey = now.toISOString().slice(0, 10);
      if (now.getHours() >= 23 && lastAutoSettlementDate !== todayKey) {
        lastAutoSettlementDate = todayKey;
        const result = await runDailySettlementBatch();
        logger.info({ batchesCreated: result.batchesCreated }, 'Automated daily settlement executed');
      }
    } catch (err) {
      logger.error({ err }, 'Background scheduler tick error');
    }
  }, 15_000);

  intervalHandle.unref();
}

export function stopBackgroundJobs(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
