import mongoose from 'mongoose';
import {
  BOOKING_ITEM_STATUSES,
  COLLECTION_METHODS,
  WALLET_TRANSACTION_TYPES,
} from '@tankerseva/shared-constants';
import { calculatePercentageMinor } from '@tankerseva/shared-types';
import { generateCode } from '../../utils/crypto.js';
import { getPlatformBusinessConfig } from '../admin/settings.service.js';
import { CityModel } from '../cities/city.model.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { syncParentBookingStatus } from '../bookings/booking.service.js';
import { SupplierProfileModel } from '../suppliers/supplierProfile.model.js';
import { SupplierSubscriptionModel } from '../subscriptions/supplierSubscription.model.js';
import { SubscriptionUsageModel } from '../subscriptions/subscriptionUsage.model.js';
import { WalletAccountModel } from '../wallets/walletAccount.model.js';
import { WalletTransactionModel } from '../wallets/walletTransaction.model.js';
import { SettlementModel } from '../settlements/settlement.model.js';

export async function getOrCreateWallet(supplierId: string) {
  let wallet = await WalletAccountModel.findOne({ supplierId });
  if (!wallet) {
    wallet = await WalletAccountModel.create({ supplierId });
  }
  return wallet;
}

/**
 * Credits supplier wallet ledger atomically upon booking item delivery + full payment completion.
 * Prevents double-crediting via unique referenceId and enforces subscription zero-commission quota.
 */
export async function settleItemToSupplierWallet(bookingItemId: string): Promise<void> {
  const item = await BookingItemModel.findById(bookingItemId);
  if (!item || !item.assignedSupplierId) return;

  if (
    item.status !== BOOKING_ITEM_STATUSES.DELIVERED &&
    item.status !== BOOKING_ITEM_STATUSES.COMPLETED
  ) {
    return;
  }

  if (item.remainingPaymentStatus !== 'PAID') {
    return;
  }

  const earningRef = `earning:${String(item._id)}`;
  const alreadyCredited = await WalletTransactionModel.exists({ referenceId: earningRef });
  if (alreadyCredited) {
    if (item.status !== BOOKING_ITEM_STATUSES.COMPLETED) {
      item.status = BOOKING_ITEM_STATUSES.COMPLETED;
      item.completedAt = new Date();
      await item.save();
      await syncParentBookingStatus(String(item.bookingId));
    }
    return;
  }

  const supplier = await SupplierProfileModel.findById(item.assignedSupplierId);
  if (!supplier) return;

  const city = await CityModel.findById(item.cityId).lean();
  const config = await getPlatformBusinessConfig();
  const wallet = await getOrCreateWallet(String(supplier._id));

  // Determine commission & zero-commission subscription quota
  const now = new Date();
  const activeSub = await SupplierSubscriptionModel.findOne({
    supplierId: supplier._id,
    status: { $in: ['ACTIVE', 'GRACE_PERIOD'] },
    expiresAt: { $gte: now },
  });

  let commissionPercent =
    supplier.customCommissionPercent ??
    city?.supplierCommissionPercent ??
    config.supplierCommissionPercent;
  let zeroCommissionApplied = false;
  let subscriptionIdUsed: mongoose.Types.ObjectId | undefined;

  if (activeSub) {
    const capacityEligible =
      activeSub.eligibleTankerCapacities.length === 0 ||
      activeSub.eligibleTankerCapacities.includes(item.capacityLiters);

    if (capacityEligible && activeSub.zeroCommissionQuotaUsed < activeSub.zeroCommissionQuotaTotal) {
      // Atomically consume 1 quota unit for completed eligible booking
      const updatedSub = await SupplierSubscriptionModel.findOneAndUpdate(
        {
          _id: activeSub._id,
          zeroCommissionQuotaUsed: { $lt: activeSub.zeroCommissionQuotaTotal },
        },
        { $inc: { zeroCommissionQuotaUsed: 1 } },
        { new: true }
      );
      if (updatedSub) {
        zeroCommissionApplied = true;
        commissionPercent = 0;
        subscriptionIdUsed = updatedSub._id;
      }
    } else if (capacityEligible) {
      commissionPercent = activeSub.commissionPercent;
    }
  }

  const commissionableBaseMinor = item.pricing.totalMinor - item.pricing.platformFeeMinor - item.pricing.taxMinor;
  const standardCommissionMinor = calculatePercentageMinor(
    commissionableBaseMinor,
    supplier.customCommissionPercent ?? city?.supplierCommissionPercent ?? config.supplierCommissionPercent
  );
  const commissionMinor = zeroCommissionApplied
    ? 0
    : calculatePercentageMinor(commissionableBaseMinor, commissionPercent);

  const supplierNetEarningMinor = commissionableBaseMinor - commissionMinor;

  if (zeroCommissionApplied && subscriptionIdUsed) {
    await SubscriptionUsageModel.create({
      supplierSubscriptionId: subscriptionIdUsed,
      supplierId: supplier._id,
      bookingId: item.bookingId,
      bookingItemId: item._id,
      quotaUnitsConsumed: 1,
      commissionSavedMinor: standardCommissionMinor,
    });
  }

  // Record gross earning credit into available balance (or adjust if remaining was collected directly by supplier)
  const isDirectCollection =
    item.remainingCollectionMethod === COLLECTION_METHODS.DIRECT_CASH ||
    item.remainingCollectionMethod === COLLECTION_METHODS.DIRECT_UPI;

  const directCollectedMinor = isDirectCollection ? item.pricing.remainingAmountMinor : 0;
  // Net payable from platform = net earning minus what supplier already collected directly in cash/UPI
  const netPlatformBalanceDelta = supplierNetEarningMinor - directCollectedMinor;

  await WalletTransactionModel.create({
    walletId: wallet._id,
    supplierId: supplier._id,
    bookingId: item.bookingId,
    bookingItemId: item._id,
    transactionType: WALLET_TRANSACTION_TYPES.BOOKING_EARNING_CREDIT,
    direction: 'CREDIT',
    bucket: 'AVAILABLE',
    amountMinor: commissionableBaseMinor,
    referenceId: earningRef,
    description: `Earning for booking item (${item.capacityLiters}L ${item.waterCategory})`,
    settlementStatus: 'PENDING',
  });

  if (commissionMinor > 0) {
    await WalletTransactionModel.create({
      walletId: wallet._id,
      supplierId: supplier._id,
      bookingId: item.bookingId,
      bookingItemId: item._id,
      transactionType: WALLET_TRANSACTION_TYPES.COMMISSION_DEBIT,
      direction: 'DEBIT',
      bucket: 'AVAILABLE',
      amountMinor: commissionMinor,
      referenceId: `commission:${String(item._id)}`,
      description: `Platform commission (${commissionPercent}%)`,
      settlementStatus: 'PENDING',
    });
  }

  if (directCollectedMinor > 0) {
    await WalletTransactionModel.create({
      walletId: wallet._id,
      supplierId: supplier._id,
      bookingId: item.bookingId,
      bookingItemId: item._id,
      transactionType: WALLET_TRANSACTION_TYPES.DIRECT_COLLECTION_ADJUSTMENT,
      direction: 'DEBIT',
      bucket: 'AVAILABLE',
      amountMinor: directCollectedMinor,
      referenceId: `direct-offset:${String(item._id)}`,
      description: `Direct ${item.remainingCollectionMethod} collected by supplier`,
      settlementStatus: 'PENDING',
    });
  }

  await WalletAccountModel.updateOne(
    { _id: wallet._id },
    {
      $inc: {
        availableBalanceMinor: netPlatformBalanceDelta,
        directCashPendingReconciliationMinor: directCollectedMinor,
      },
    }
  );

  item.commissionPercentApplied = commissionPercent;
  item.commissionMinor = commissionMinor;
  item.supplierNetEarningMinor = supplierNetEarningMinor;
  item.zeroCommissionApplied = zeroCommissionApplied;
  item.subscriptionIdUsed = subscriptionIdUsed;
  item.status = BOOKING_ITEM_STATUSES.COMPLETED;
  item.completedAt = new Date();
  await item.save();

  await SupplierProfileModel.updateOne(
    { _id: supplier._id },
    { $inc: { totalCompletedDeliveries: 1 } }
  );

  await syncParentBookingStatus(String(item.bookingId));
}

export async function runDailySettlementBatch(adminUserId?: string): Promise<{
  batchesCreated: number;
  settlements: unknown[];
}> {
  const wallets = await WalletAccountModel.find({
    availableBalanceMinor: { $gt: 0 },
  });

  const created = [];
  const now = new Date();
  const periodStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  for (const wallet of wallets) {
    const payableMinor = wallet.availableBalanceMinor;
    if (payableMinor <= 0) continue;

    const pendingItems = await BookingItemModel.find({
      assignedSupplierId: wallet.supplierId,
      status: BOOKING_ITEM_STATUSES.COMPLETED,
    })
      .limit(200)
      .lean();

    const grossBookingMinor = pendingItems.reduce((s, i) => s + i.pricing.totalMinor, 0);
    const commissionMinor = pendingItems.reduce((s, i) => s + (i.commissionMinor ?? 0), 0);

    const settlement = await SettlementModel.create({
      batchCode: generateCode('STL'),
      supplierId: wallet.supplierId,
      periodStart,
      periodEnd: now,
      bookingItemIds: pendingItems.map((i) => i._id),
      grossBookingMinor,
      commissionMinor,
      premiumExemptionMinor: 0,
      directCollectionOffsetMinor: wallet.directCashPendingReconciliationMinor,
      refundAdjustmentMinor: 0,
      netPayableMinor: payableMinor,
      status: 'PENDING',
      processedByUserId: adminUserId ? new mongoose.Types.ObjectId(adminUserId) : undefined,
    });

    await WalletTransactionModel.create({
      walletId: wallet._id,
      supplierId: wallet.supplierId,
      settlementId: settlement._id,
      transactionType: WALLET_TRANSACTION_TYPES.SETTLEMENT_PAYOUT,
      direction: 'DEBIT',
      bucket: 'AVAILABLE',
      amountMinor: payableMinor,
      referenceId: `settlement:${String(settlement._id)}`,
      description: `Settlement batch ${settlement.batchCode}`,
      settlementStatus: 'SETTLED',
      createdByUserId: adminUserId ? new mongoose.Types.ObjectId(adminUserId) : undefined,
    });

    await WalletAccountModel.updateOne(
      { _id: wallet._id },
      {
        $inc: {
          availableBalanceMinor: -payableMinor,
          settledTotalMinor: payableMinor,
        },
        $set: { directCashPendingReconciliationMinor: 0 },
      }
    );

    created.push(settlement);
  }

  return { batchesCreated: created.length, settlements: created };
}
