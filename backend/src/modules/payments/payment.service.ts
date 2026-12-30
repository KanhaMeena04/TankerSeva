import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  BOOKING_ITEM_STATUSES,
  COLLECTION_METHODS,
  NOTIFICATION_EVENTS,
  PAYMENT_PROVIDERS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUSES,
  WALLET_TRANSACTION_TYPES,
  type CollectionMethod,
  type PaymentPurpose,
} from '@tankerseva/shared-constants';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { generateCode } from '../../utils/crypto.js';
import { getIntegrationConfig } from '../admin/settings.service.js';
import { BookingModel } from '../bookings/booking.model.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { confirmBookingAfterAdvancePayment } from '../bookings/booking.service.js';
import { dispatchNotification } from '../notifications/notification.service.js';
import { RefundModel } from '../refunds/refund.model.js';
import { UserModel } from '../users/user.model.js';
import { getOrCreateWallet, settleItemToSupplierWallet } from '../wallets/wallet.service.js';
import { WalletAccountModel } from '../wallets/walletAccount.model.js';
import { WalletTransactionModel } from '../wallets/walletTransaction.model.js';
import { CashCollectionModel } from './cashCollection.model.js';
import { PaymentTransactionModel } from './paymentTransaction.model.js';

export function computeGatewaySignature(orderId: string, paymentId: string): string {
  return crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export function verifyWebhookHmac(rawBody: string, signature: string): boolean {
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function serializePaymentTx(tx: { toObject: () => Record<string, unknown>; _id: unknown }) {
  const obj = tx.toObject();
  return {
    ...obj,
    id: String(tx._id),
    bookingId: obj.bookingId ? String(obj.bookingId) : undefined,
    bookingItemId: obj.bookingItemId ? String(obj.bookingItemId) : undefined,
    userId: String(obj.userId),
  };
}

export async function createPaymentOrder(params: {
  userId: string;
  bookingId: string;
  bookingItemId?: string;
  purpose: PaymentPurpose;
  idempotencyKey: string;
}) {
  const existing = await PaymentTransactionModel.findOne({ idempotencyKey: params.idempotencyKey });
  if (existing) {
    return {
      transaction: serializePaymentTx(existing),
      gatewayOrder: {
        orderId: existing.gatewayOrderId ?? '',
        amountMinor: existing.amountMinor,
        currency: existing.currency,
        keyId: env.RAZORPAY_KEY_ID,
        provider: existing.provider,
      },
    };
  }

  const booking = await BookingModel.findById(params.bookingId);
  if (!booking) throw new NotFoundError('Booking');
  if (String(booking.customerId) !== params.userId) {
    throw new ForbiddenError('Cannot initiate payment for another user booking');
  }

  let amountMinor = booking.advanceAmountMinor;
  if (params.purpose === PAYMENT_PURPOSES.BALANCE) {
    if (params.bookingItemId) {
      const item = await BookingItemModel.findOne({
        _id: params.bookingItemId,
        bookingId: booking._id,
      });
      if (!item) throw new NotFoundError('Booking item');
      if (item.remainingPaymentStatus === 'PAID') {
        throw new BadRequestError('Remaining balance is already paid for this item');
      }
      amountMinor = item.pricing.remainingAmountMinor;
    } else {
      amountMinor = Math.max(0, booking.remainingAmountMinor - booking.remainingPaidMinor);
    }
  }

  if (amountMinor <= 0) {
    throw new BadRequestError('Payment amount must be greater than zero');
  }

  const cfg = await getIntegrationConfig();
  const gatewayOrderId = `order_${crypto.randomBytes(8).toString('hex')}`;
  const provider =
    cfg.paymentGatewayProvider === 'cashfree'
      ? PAYMENT_PROVIDERS.CASHFREE
      : PAYMENT_PROVIDERS.RAZORPAY;

  let paymentSessionId: string | undefined;

  if (
    provider === PAYMENT_PROVIDERS.CASHFREE &&
    env.NODE_ENV !== 'test' &&
    cfg.cashfreeAppId &&
    cfg.cashfreeSecretKey
  ) {
    const customer = await UserModel.findById(params.userId).lean();
    const cfBase =
      cfg.cashfreeEnv === 'sandbox'
        ? 'https://sandbox.cashfree.com/pg/orders'
        : 'https://api.cashfree.com/pg/orders';
    const orderAmountInr = Number((amountMinor / 100).toFixed(2));
    const cleanPhone = (customer?.mobile || '9999999999').replace(/[^\d]/g, '').slice(-10) || '9999999999';
    const apiPublicBase =
      cfg.cashfreeEnv === 'production' || env.NODE_ENV === 'production'
        ? 'https://tankerseva.onrender.com'
        : `http://localhost:${env.PORT || 5000}`;

    const cfRes = (await fetch(cfBase, {
      method: 'POST',
      headers: {
        'x-client-id': cfg.cashfreeAppId,
        'x-client-secret': cfg.cashfreeSecretKey,
        'x-api-version': '2023-08-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        order_id: gatewayOrderId,
        order_amount: orderAmountInr,
        order_currency: 'INR',
        customer_details: {
          customer_id: params.userId,
          customer_name: customer?.name || 'TankerSeva Customer',
          customer_email: customer?.email || 'customer@tankerseva.com',
          customer_phone: cleanPhone,
        },
        order_meta: {
          return_url: `${apiPublicBase}/api/v1/payments/cashfree/return?order_id={order_id}&bookingId=${params.bookingId}`,
        },
      }),
    })) as unknown as { ok: boolean; status: number; json: () => Promise<unknown>; text: () => Promise<string> };

    if (cfRes.ok) {
      const cfData = (await cfRes.json()) as { payment_session_id?: string };
      paymentSessionId = cfData.payment_session_id;
    } else {
      const errText = await cfRes.text();
      logger.warn({ status: cfRes.status, errText, gatewayOrderId }, 'Cashfree order creation returned non-OK');
      throw new BadRequestError(`Cashfree error (${cfRes.status}): ${errText}`);
    }
  }

  const transaction = await PaymentTransactionModel.create({
    bookingId: booking._id,
    bookingItemId: params.bookingItemId ? new mongoose.Types.ObjectId(params.bookingItemId) : undefined,
    userId: new mongoose.Types.ObjectId(params.userId),
    provider,
    purpose: params.purpose,
    status: PAYMENT_STATUSES.CREATED,
    amountMinor,
    currency: 'INR',
    gatewayOrderId,
    idempotencyKey: params.idempotencyKey,
  });

  return {
    transaction: serializePaymentTx(transaction),
    gatewayOrder: {
      orderId: gatewayOrderId,
      amountMinor,
      currency: 'INR',
      keyId: provider === PAYMENT_PROVIDERS.CASHFREE ? cfg.cashfreeAppId ?? '' : cfg.razorpayKeyId,
      provider,
      paymentSessionId,
      cashfreeEnv: cfg.cashfreeEnv,
    },
  };
}

export async function verifyCashfreeOrder(transactionId: string) {
  const tx = await PaymentTransactionModel.findById(transactionId);
  if (!tx) throw new NotFoundError('Payment transaction');
  if (tx.status === PAYMENT_STATUSES.CAPTURED) {
    return { verified: true, transaction: serializePaymentTx(tx) };
  }

  const cfg = await getIntegrationConfig();
  if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey || !tx.gatewayOrderId) {
    throw new BadRequestError('Cashfree credentials or order ID missing');
  }

  const cfBase =
    cfg.cashfreeEnv === 'sandbox'
      ? `https://sandbox.cashfree.com/pg/orders/${tx.gatewayOrderId}`
      : `https://api.cashfree.com/pg/orders/${tx.gatewayOrderId}`;

  const res = (await fetch(cfBase, {
    headers: {
      'x-client-id': cfg.cashfreeAppId,
      'x-client-secret': cfg.cashfreeSecretKey,
      'x-api-version': '2023-08-01',
    },
  })) as unknown as { ok: boolean; json: () => Promise<unknown> };

  if (!res.ok) {
    throw new BadRequestError('Could not verify Cashfree order status');
  }

  const orderData = (await res.json()) as { order_status?: string; cf_order_id?: string | number };
  if (orderData.order_status !== 'PAID') {
    throw new BadRequestError(`Cashfree order status is ${orderData.order_status ?? 'PENDING'}`);
  }

  const paymentId = String(orderData.cf_order_id ?? tx.gatewayOrderId);
  const signature = computeGatewaySignature(tx.gatewayOrderId, paymentId);
  return verifyGatewayPayment({
    transactionId: String(tx._id),
    gatewayOrderId: tx.gatewayOrderId,
    gatewayPaymentId: paymentId,
    gatewaySignature: signature,
  });
}

export async function verifyCashfreeOrderByGatewayId(gatewayOrderId: string) {
  const tx = await PaymentTransactionModel.findOne({ gatewayOrderId });
  if (!tx) throw new NotFoundError('Payment transaction');
  return verifyCashfreeOrder(String(tx._id));
}

export async function executeCashfreePayout(params: {
  transferId: string;
  amountInr: number;
  beneId: string;
  name: string;
  phone: string;
  bankAccount?: string;
  ifsc?: string;
}) {
  const cfg = await getIntegrationConfig();
  if (!cfg.cashfreePayoutClientId || !cfg.cashfreePayoutClientSecret) {
    return { mode: 'LEDGER_SETTLED', transferId: params.transferId };
  }
  logger.info(
    { transferId: params.transferId, amountInr: params.amountInr, beneId: params.beneId },
    'Cashfree Payout credentials configured — ready for bank transfer'
  );
  return { mode: 'CASHFREE_PAYOUT_READY', transferId: params.transferId };
}

export async function verifyGatewayPayment(params: {
  transactionId: string;
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature: string;
}) {
  const tx = await PaymentTransactionModel.findById(params.transactionId);
  if (!tx) throw new NotFoundError('Payment transaction');

  if (tx.status === PAYMENT_STATUSES.CAPTURED) {
    return { verified: true, transaction: serializePaymentTx(tx) };
  }

  if (tx.gatewayOrderId !== params.gatewayOrderId) {
    throw new BadRequestError('Gateway order ID mismatch');
  }

  const expectedSignature = computeGatewaySignature(params.gatewayOrderId, params.gatewayPaymentId);
  const sigA = Buffer.from(params.gatewaySignature);
  const sigB = Buffer.from(expectedSignature);

  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    tx.status = PAYMENT_STATUSES.FAILED;
    await tx.save();
    throw new UnauthorizedError('Invalid payment gateway signature');
  }

  const updatedTx = await PaymentTransactionModel.findOneAndUpdate(
    { _id: params.transactionId, status: { $ne: PAYMENT_STATUSES.CAPTURED } },
    {
      $set: {
        gatewayPaymentId: params.gatewayPaymentId,
        gatewaySignature: params.gatewaySignature,
        status: PAYMENT_STATUSES.CAPTURED,
        verifiedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updatedTx) {
    const latest = await PaymentTransactionModel.findById(params.transactionId);
    return { verified: true, transaction: serializePaymentTx(latest ?? tx) };
  }

  tx.gatewayPaymentId = updatedTx.gatewayPaymentId;
  tx.gatewaySignature = updatedTx.gatewaySignature;
  tx.status = updatedTx.status;
  tx.verifiedAt = updatedTx.verifiedAt;

  if (tx.purpose === PAYMENT_PURPOSES.ADVANCE && tx.bookingId) {
    await confirmBookingAfterAdvancePayment(String(tx.bookingId), tx.amountMinor);
  } else if (tx.purpose === PAYMENT_PURPOSES.BALANCE && tx.bookingId) {
    if (tx.bookingItemId) {
      await BookingItemModel.updateOne(
        { _id: tx.bookingItemId },
        {
          $set: {
            remainingPaymentStatus: 'PAID',
            remainingCollectionMethod: COLLECTION_METHODS.ONLINE_GATEWAY,
          },
        }
      );
      await BookingModel.updateOne(
        { _id: tx.bookingId },
        { $inc: { remainingPaidMinor: tx.amountMinor } }
      );
      await settleItemToSupplierWallet(String(tx.bookingItemId));
    } else {
      const items = await BookingItemModel.find({
        bookingId: tx.bookingId,
        remainingPaymentStatus: 'PENDING',
      });
      await BookingModel.updateOne(
        { _id: tx.bookingId },
        { $inc: { remainingPaidMinor: tx.amountMinor } }
      );
      for (const item of items) {
        item.remainingPaymentStatus = 'PAID';
        item.remainingCollectionMethod = COLLECTION_METHODS.ONLINE_GATEWAY;
        await item.save();
        await settleItemToSupplierWallet(String(item._id));
      }
    }
  }

  await dispatchNotification({
    userId: String(tx.userId),
    event: NOTIFICATION_EVENTS.PAYMENT_RECEIVED,
    title: 'Booking Payment Confirmed',
    body: `Your payment of ₹${(tx.amountMinor / 100).toFixed(2)} is confirmed. Finding your verified water tanker.`,
    data: { transactionId: String(tx._id), bookingId: tx.bookingId ? String(tx.bookingId) : undefined },
  });

  return { verified: true, transaction: serializePaymentTx(tx) };
}

export async function recordDirectSupplierCollection(params: {
  bookingItemId: string;
  supplierId: string;
  collectedByUserId: string;
  method: CollectionMethod;
  amountMinor: number;
  upiReference?: string;
  notes?: string;
}) {
  const item = await BookingItemModel.findById(params.bookingItemId);
  if (!item) throw new NotFoundError('Booking item');

  if (String(item.assignedSupplierId) !== params.supplierId) {
    throw new ForbiddenError('Booking item does not belong to this supplier');
  }

  if (item.remainingPaymentStatus === 'PAID') {
    throw new BadRequestError('Remaining balance has already been settled');
  }

  if (params.amountMinor !== item.pricing.remainingAmountMinor) {
    throw new BadRequestError(
      `Direct collection amount must equal remaining balance (${item.pricing.remainingAmountMinor} paise)`
    );
  }

  const record = await CashCollectionModel.create({
    bookingId: item.bookingId,
    bookingItemId: item._id,
    supplierId: item.assignedSupplierId,
    collectedByUserId: new mongoose.Types.ObjectId(params.collectedByUserId),
    method: params.method,
    amountMinor: params.amountMinor,
    upiReference: params.upiReference,
    notes: params.notes,
  });

  item.remainingPaymentStatus = 'PAID';
  item.remainingCollectionMethod = params.method;
  await item.save();

  await BookingModel.updateOne(
    { _id: item.bookingId },
    { $inc: { remainingPaidMinor: params.amountMinor } }
  );

  await settleItemToSupplierWallet(String(item._id));

  await dispatchNotification({
    userId: String(item.customerId),
    event: NOTIFICATION_EVENTS.PAYMENT_RECEIVED,
    title: 'Balance Payment Recorded',
    body: `Direct ${params.method === COLLECTION_METHODS.DIRECT_CASH ? 'Cash' : 'UPI'} payment recorded.`,
    data: { bookingId: String(item.bookingId), bookingItemId: String(item._id) },
  });

  return record;
}

export async function initiateRefund(params: {
  bookingId: string;
  amountMinor: number;
  reason: string;
  adminUserId: string;
  idempotencyKey: string;
}) {
  const existing = await RefundModel.findOne({ idempotencyKey: params.idempotencyKey });
  if (existing) return existing;

  const paymentTx = await PaymentTransactionModel.findOne({
    bookingId: params.bookingId,
    status: PAYMENT_STATUSES.CAPTURED,
  }).sort({ createdAt: -1 });

  if (!paymentTx) {
    throw new BadRequestError('No captured payment transaction found to refund');
  }

  if (params.amountMinor > paymentTx.amountMinor) {
    throw new BadRequestError('Refund amount exceeds captured transaction amount');
  }

  const refund = await RefundModel.create({
    bookingId: paymentTx.bookingId,
    bookingItemId: paymentTx.bookingItemId,
    paymentTransactionId: paymentTx._id,
    userId: paymentTx.userId,
    amountMinor: params.amountMinor,
    reason: params.reason,
    status: 'PROCESSED',
    gatewayRefundId: generateCode('RFND'),
    idempotencyKey: params.idempotencyKey,
    processedByUserId: new mongoose.Types.ObjectId(params.adminUserId),
    processedAt: new Date(),
  });

  paymentTx.status =
    params.amountMinor === paymentTx.amountMinor
      ? PAYMENT_STATUSES.REFUNDED
      : PAYMENT_STATUSES.PARTIALLY_REFUNDED;
  await paymentTx.save();

  // If supplier already had wallet credited for this item, debit refund adjustment
  if (paymentTx.bookingItemId) {
    const item = await BookingItemModel.findById(paymentTx.bookingItemId);
    if (item?.assignedSupplierId && item.status === BOOKING_ITEM_STATUSES.COMPLETED) {
      const wallet = await getOrCreateWallet(String(item.assignedSupplierId));
      await WalletTransactionModel.create({
        walletId: wallet._id,
        supplierId: item.assignedSupplierId,
        bookingId: item.bookingId,
        bookingItemId: item._id,
        transactionType: WALLET_TRANSACTION_TYPES.REFUND_DEDUCTION,
        direction: 'DEBIT',
        bucket: 'AVAILABLE',
        amountMinor: params.amountMinor,
        referenceId: `refund:${String(refund._id)}`,
        description: `Refund deduction: ${params.reason}`,
        settlementStatus: 'N/A',
      });
      await WalletAccountModel.updateOne(
        { _id: wallet._id },
        { $inc: { availableBalanceMinor: -params.amountMinor } }
      );
    }
  }

  await dispatchNotification({
    userId: String(paymentTx.userId),
    event: NOTIFICATION_EVENTS.REFUND_PROCESSED,
    title: 'Refund Processed',
    body: `Refund of INR ${(params.amountMinor / 100).toFixed(2)} has been processed.`,
    data: { bookingId: String(paymentTx.bookingId), refundId: String(refund._id) },
  });

  return refund;
}
