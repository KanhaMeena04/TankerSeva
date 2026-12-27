import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { PAYMENT_PURPOSES, PERMISSIONS, USER_ROLES } from '@tankerseva/shared-constants';
import { objectIdSchema, recordDirectCollectionSchema } from '@tankerseva/shared-schemas';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  authenticate,
  requireAdminPermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { env } from '../../config/env.js';
import { createSignedFileToken, verifySignedFileToken } from '../../services/storage.service.js';
import { BookingModel } from '../bookings/booking.model.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { UserModel } from '../users/user.model.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { PaymentTransactionModel } from './paymentTransaction.model.js';
import {
  createPaymentOrder,
  initiateRefund,
  recordDirectSupplierCollection,
  verifyCashfreeOrder,
  verifyGatewayPayment,
  verifyWebhookHmac,
} from './payment.service.js';

export const paymentRouter = Router();

const createOrderSchema = z.object({
  bookingId: objectIdSchema,
  bookingItemId: objectIdSchema.optional(),
  purpose: z.enum([PAYMENT_PURPOSES.ADVANCE, PAYMENT_PURPOSES.BALANCE]),
});

const verifyPaymentSchema = z.object({
  transactionId: objectIdSchema,
  gatewayOrderId: z.string().min(4),
  gatewayPaymentId: z.string().min(4),
  gatewaySignature: z.string().min(8),
});

paymentRouter.post(
  '/payments/create-order',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(createOrderSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const idempotencyKey = req.header('Idempotency-Key') ?? `${req.actor!.userId}:${req.body.bookingId}:${req.body.purpose}:${Date.now()}`;
      const result = await createPaymentOrder({
        userId: req.actor!.userId,
        bookingId: req.body.bookingId,
        bookingItemId: req.body.bookingItemId,
        purpose: req.body.purpose,
        idempotencyKey,
      });
      sendSuccess(res, result, 'Payment order created', 201);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/verify',
  authenticate,
  validateBody(verifyPaymentSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await verifyGatewayPayment(req.body);
      sendSuccess(res, result, 'Payment verified successfully');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/cashfree/verify',
  authenticate,
  validateBody(z.object({ transactionId: objectIdSchema })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await verifyCashfreeOrder(req.body.transactionId);
      sendSuccess(res, result, 'Cashfree payment verified successfully');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/sandbox-complete',
  authenticate,
  validateBody(z.object({ transactionId: objectIdSchema })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { env } = await import('../../config/env.js');
      if (env.NODE_ENV === 'production' && !env.RAZORPAY_KEY_ID.includes('placeholder')) {
        throw new BadRequestError('Sandbox payment completion is disabled in live production mode');
      }
      const tx = await PaymentTransactionModel.findById(req.body.transactionId);
      if (!tx || String(tx.userId) !== req.actor!.userId) {
        throw new BadRequestError('Payment transaction not found');
      }
      const { computeGatewaySignature } = await import('./payment.service.js');
      const gatewayPaymentId = `pay_sandbox_${Date.now().toString(36)}`;
      const gatewaySignature = computeGatewaySignature(tx.gatewayOrderId ?? '', gatewayPaymentId);
      const result = await verifyGatewayPayment({
        transactionId: String(tx._id),
        gatewayOrderId: tx.gatewayOrderId ?? '',
        gatewayPaymentId,
        gatewaySignature,
      });
      sendSuccess(res, result, 'Sandbox payment verified and confirmed');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post('/payments/webhook', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.header('x-razorpay-signature') ?? req.header('x-webhook-signature') ?? '';
    const rawBody = JSON.stringify(req.body);
    if (!signature || !verifyWebhookHmac(rawBody, signature)) {
      throw new UnauthorizedError('Invalid payment webhook signature');
    }

    const eventId = req.body?.event_id ?? req.header('x-razorpay-event-id');
    if (eventId) {
      const duplicate = await PaymentTransactionModel.exists({ webhookEventId: eventId });
      if (duplicate) {
        sendSuccess(res, { processed: true, idempotent: true });
        return;
      }
    }

    const orderId = req.body?.payload?.payment?.entity?.order_id;
    const paymentId = req.body?.payload?.payment?.entity?.id;
    if (orderId && paymentId) {
      const tx = await PaymentTransactionModel.findOne({ gatewayOrderId: orderId });
      if (tx && tx.status !== 'CAPTURED') {
        tx.status = 'CAPTURED';
        tx.gatewayPaymentId = paymentId;
        tx.webhookEventId = eventId;
        tx.verifiedAt = new Date();
        await tx.save();
      }
    }

    sendSuccess(res, { processed: true });
  } catch (err) {
    next(err);
  }
});

paymentRouter.get(
  '/payments/my',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const txs = await PaymentTransactionModel.find({
        userId: req.actor!.userId,
        status: { $in: ['CAPTURED', 'REFUNDED', 'PARTIALLY_REFUNDED'] },
      })
        .sort({ createdAt: -1 })
        .lean();

      const bookingIds = Array.from(
        new Set(txs.map((t) => (t.bookingId ? String(t.bookingId) : '')).filter(Boolean))
      );
      const bookings =
        bookingIds.length > 0
          ? await BookingModel.find({ _id: { $in: bookingIds } })
              .select('bookingCode waterCategory totalAmountMinor advancePaidMinor remainingPaidMinor deliveryAddress')
              .lean()
          : [];
      const bookingMap = new Map(bookings.map((b) => [String(b._id), b]));

      sendSuccess(
        res,
        txs.map((t) => {
          const bk = t.bookingId ? bookingMap.get(String(t.bookingId)) : undefined;
          const token = createSignedFileToken(String(t._id));
          return {
            ...t,
            id: String(t._id),
            invoiceNumber: `INV-${String(t._id).slice(-6).toUpperCase()}`,
            invoiceUrl: `/api/${env.API_VERSION}/payments/invoice/${token}`,
            booking: bk
              ? {
                  id: String(bk._id),
                  bookingCode: bk.bookingCode,
                  waterCategory: bk.waterCategory,
                  totalAmountMinor: bk.totalAmountMinor,
                  advancePaidMinor: bk.advancePaidMinor,
                  remainingPaidMinor: bk.remainingPaidMinor,
                  addressLine: [
                    bk.deliveryAddress?.houseOrFlat,
                    bk.deliveryAddress?.localityName,
                    bk.deliveryAddress?.pincode,
                  ]
                    .filter(Boolean)
                    .join(', '),
                }
              : null,
          };
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.get(
  '/payments/booking-invoice/:bookingId',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await BookingModel.findOne({
        _id: req.params.bookingId,
        customerId: req.actor!.userId,
      }).lean();
      if (!booking) throw new NotFoundError('Booking');
      const token = createSignedFileToken(`booking:${String(booking._id)}`);
      sendSuccess(res, {
        invoiceNumber: `INV-${String(booking._id).slice(-6).toUpperCase()}`,
        invoiceUrl: `/api/${env.API_VERSION}/payments/invoice/${token}`,
      });
    } catch (err) {
      next(err);
    }
  }
);

function amountToWords(num: number): string {
  const rounded = Math.round(num);
  if (rounded <= 0) return 'Zero Rupees Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (n: number): string =>
    n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`;
  const threeDigits = (n: number): string =>
    n >= 100 ? `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' + twoDigits(n % 100) : ''}` : twoDigits(n);
  let words = '';
  const lakh = Math.floor(rounded / 100000);
  const thousand = Math.floor((rounded % 100000) / 1000);
  const rest = rounded % 1000;
  if (lakh) words += `${twoDigits(lakh)} Lakh `;
  if (thousand) words += `${twoDigits(thousand)} Thousand `;
  if (rest) words += `${threeDigits(rest)} `;
  return `${words.trim()} Rupees Only /-`;
}

paymentRouter.get('/payments/invoice/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawId = verifySignedFileToken(String(req.params.token));
    if (!rawId) throw new UnauthorizedError('Invalid or expired invoice link');

    let tx = null;
    let booking = null;
    if (rawId.startsWith('booking:')) {
      const bookingId = rawId.slice('booking:'.length);
      booking = await BookingModel.findById(bookingId).lean();
      if (!booking) throw new NotFoundError('Booking');
      tx = await PaymentTransactionModel.findOne({ bookingId: booking._id, status: 'CAPTURED' })
        .sort({ createdAt: -1 })
        .lean();
    } else {
      tx = await PaymentTransactionModel.findById(rawId).lean();
      if (!tx) throw new NotFoundError('Payment transaction');
      booking = tx.bookingId ? await BookingModel.findById(tx.bookingId).lean() : null;
    }

    const customerId = booking?.customerId ?? tx?.userId;
    const [user, bookingItems] = await Promise.all([
      customerId ? UserModel.findById(customerId).select('name mobile email').lean() : Promise.resolve(null),
      booking ? BookingItemModel.find({ bookingId: booking._id }).lean() : Promise.resolve([]),
    ]);
    const invoiceIdSource = booking?._id ?? tx?._id ?? rawId;
    const invoiceNo = `INV-${String(invoiceIdSource).slice(-6).toUpperCase()}`;
    const totalMinor = booking?.totalAmountMinor ?? tx?.amountMinor ?? 0;
    const paidMinor = booking
      ? (booking.advancePaidMinor ?? 0) + (booking.remainingPaidMinor ?? 0)
      : (tx?.amountMinor ?? 0);
    const balanceMinor = Math.max(0, totalMinor - paidMinor);
    const platformFeeMinor = bookingItems.reduce(
      (sum, it) => sum + Number(it.pricing?.platformFeeMinor ?? 0),
      0
    );
    const gstMinor = bookingItems.reduce(
      (sum, it) => sum + Number((it.pricing as { taxMinor?: number } | undefined)?.taxMinor ?? 0),
      0
    );
    const taxableMinor = Math.max(0, totalMinor - gstMinor - platformFeeMinor);

    const fmt = (m: number) => (m / 100).toFixed(2);
    const paidAt = new Date(tx?.verifiedAt || booking?.createdAt || Date.now()).toLocaleString('en-IN');
    const addr = booking
      ? [
          booking.deliveryAddress?.houseOrFlat,
          booking.deliveryAddress?.localityName,
          booking.deliveryAddress?.pincode,
        ]
          .filter(Boolean)
          .join(', ')
      : '-';
    const playStoreUrl = 'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.customer';
    const qrSrc = `https://quickchart.io/qr?size=110&text=${encodeURIComponent(playStoreUrl)}`;

    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>TankerSeva Invoice ${invoiceNo}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, sans-serif; background: #F4F7FA; margin: 0; padding: 12px; color: #123456; }
  .card { width: 100%; max-width: 794px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 4px 18px rgba(0,0,0,0.06); }
  .tableWrap { width: 100%; overflow-x: auto; }
  .orig { font-size: 10px; color: #64748B; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #123456; padding-bottom: 14px; gap: 16px; flex-wrap: wrap; }
  .brandWrap { display: flex; align-items: center; gap: 12px; }
  .logoBox { width: 52px; height: 52px; border-radius: 12px; background: #123456; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 20px; }
  .brandName { font-size: 22px; font-weight: 900; color: #123456; }
  .brandMeta { font-size: 12px; color: #475569; line-height: 1.5; margin-top: 2px; }
  .invTitle { font-size: 22px; font-weight: 900; color: #009F9A; text-align: right; }
  .invMeta { font-size: 12px; color: #334155; text-align: right; line-height: 1.6; }
  .twoCol { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 16px 0; }
  .pillHdr { background: #123456; color: #fff; font-weight: 800; font-size: 12px; padding: 6px 12px; border-radius: 6px; display: inline-block; margin-bottom: 6px; }
  .partyText { font-size: 13px; color: #334155; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
  th { background: #123456; color: #fff; padding: 9px 10px; text-align: left; font-size: 12px; }
  td { padding: 10px; border-bottom: 1px solid #E2E8F0; }
  .subRow td { font-weight: 800; background: #F8FAFC; border-top: 1.5px solid #123456; }
  .bottomGrid { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 18px; margin-top: 18px; align-items: start; }
  .bankBox { border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px; font-size: 12px; line-height: 1.6; }
  .qrRow { display: flex; align-items: center; gap: 12px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed #CBD5E1; }
  .sumTable { width: 100%; border-collapse: collapse; font-size: 13px; }
  .sumTable td { padding: 7px 6px; border-bottom: 1px solid #E2E8F0; }
  .sumTable .tot td { font-weight: 900; font-size: 15px; border-top: 2px solid #123456; border-bottom: 2px solid #123456; color: #123456; }
  .words { margin-top: 10px; font-size: 12px; text-align: right; color: #334155; }
  .terms { margin-top: 16px; font-size: 11px; color: #475569; line-height: 1.6; border-top: 1px solid #E2E8F0; padding-top: 10px; }
  .print-btn { margin-top: 18px; background: #123456; color: #fff; border: none; padding: 12px 20px; border-radius: 10px; font-weight: 800; cursor: pointer; width: 100%; font-size: 14px; }
  @media print { .print-btn { display: none; } body { background: #fff; padding: 0; } .card { box-shadow: none; } }
</style>
</head>
<body>
  <div class="card">
    <div class="orig">ORIGINAL FOR RECIPIENT</div>
    <div class="top">
      <div class="brandWrap">
        <div class="logoBox">TS</div>
        <div>
          <div class="brandName">TankerSeva</div>
          <div class="brandMeta">
            Support: support@tankerseva.in<br/>
            Helpline: +91 1800-120-8265 · tankerseva.com
          </div>
        </div>
      </div>
      <div>
        <div class="invTitle">Tax Invoice</div>
        <div class="invMeta">
          <strong>Invoice No:</strong> ${esc(invoiceNo)}<br/>
          <strong>Order ID:</strong> #${esc(booking?.bookingCode || '-')}<br/>
          <strong>Date:</strong> ${esc(paidAt)}
        </div>
      </div>
    </div>

    <div class="twoCol">
      <div>
        <div class="pillHdr">Bill To</div>
        <div class="partyText">
          <strong>${esc(user?.name || booking?.deliveryAddress?.contactName || 'Customer')}</strong><br/>
          Phone: ${esc(user?.mobile || booking?.deliveryAddress?.contactMobile || '-')}<br/>
          ${user?.email ? `Email: ${esc(user.email)}` : ''}
        </div>
      </div>
      <div>
        <div class="pillHdr">Deliver To</div>
        <div class="partyText">
          <strong>${esc(booking?.deliveryAddress?.contactName || user?.name || 'Customer')}</strong><br/>
          ${esc(addr)}<br/>
          Phone: ${esc(booking?.deliveryAddress?.contactMobile || user?.mobile || '-')}
        </div>
      </div>
    </div>

    <div class="tableWrap">
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Water Tanker Service</th>
          <th>Type</th>
          <th>Base Charge</th>
          <th>Platform Fee</th>
          <th>GST</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>1</td>
          <td>${esc(booking?.waterCategory || 'WATER')} Tanker Supply</td>
          <td>${esc(booking?.bookingType || 'INSTANT')}</td>
          <td>₹${fmt(taxableMinor)}</td>
          <td>₹${fmt(platformFeeMinor)}</td>
          <td>₹${fmt(gstMinor)}</td>
          <td><strong>₹${fmt(totalMinor)}</strong></td>
        </tr>
        <tr class="subRow">
          <td colspan="6">Sub Total</td>
          <td>₹${fmt(totalMinor)}</td>
        </tr>
      </tbody>
    </table>
    </div>

    <div class="bottomGrid">
      <div class="bankBox">
        <strong>Payment &amp; Support Details</strong><br/>
        Gateway: ${esc(tx?.provider || 'CASHFREE')}<br/>
        Ref ID: ${esc(tx?.gatewayOrderId || String(tx?._id || invoiceIdSource).slice(-10))}<br/>
        Status: <strong>${esc(balanceMinor === 0 ? 'PAID IN FULL' : 'ADVANCE PAID')}</strong>
        <div class="qrRow">
          <img src="${qrSrc}" alt="TankerSeva App QR" width="84" height="84" style="border-radius:8px;border:1px solid #CBD5E1;" />
          <div>
            <strong>Scan for TankerSeva App</strong><br/>
            Download &amp; book water tankers on Google Play Store.<br/>
            <span style="color:#009F9A;font-weight:700;">play.google.com/store</span>
          </div>
        </div>
      </div>
      <div>
        <table class="sumTable">
          <tr><td>Taxable Amount</td><td style="text-align:right;">₹${fmt(taxableMinor)}</td></tr>
          <tr><td>Platform Fee</td><td style="text-align:right;">₹${fmt(platformFeeMinor)}</td></tr>
          <tr><td>GST &amp; Taxes</td><td style="text-align:right;">₹${fmt(gstMinor)}</td></tr>
          <tr class="tot"><td>Total Amount</td><td style="text-align:right;">₹${fmt(totalMinor)}</td></tr>
          <tr><td>Paid Amount</td><td style="text-align:right;color:#047857;font-weight:800;">₹${fmt(paidMinor)}</td></tr>
          <tr><td>Balance Due</td><td style="text-align:right;color:#B45309;font-weight:800;">₹${fmt(balanceMinor)}</td></tr>
        </table>
        <div class="words">
          <strong>Total Amount in Words:</strong><br/>
          ${esc(amountToWords(totalMinor / 100))}
        </div>
      </div>
    </div>

    <div class="terms">
      <strong>Terms &amp; Conditions:</strong><br/>
      1. Water tanker delivery is verified via 4-digit customer Gate PIN.<br/>
      2. For any billing or delivery support, contact support@tankerseva.in or +91 1800-120-8265.
    </div>

    <button class="print-btn" onclick="window.print()">Download / Print Invoice PDF</button>
  </div>
</body>
</html>`);
  } catch (err) {
    next(err);
  }
});

paymentRouter.post(
  '/collections/direct',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF, USER_ROLES.DRIVER),
  validateBody(recordDirectCollectionSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor!.supplierId) {
        throw new BadRequestError('Supplier context required for direct collection');
      }
      const record = await recordDirectSupplierCollection({
        bookingItemId: req.body.bookingItemId,
        supplierId: req.actor!.supplierId,
        collectedByUserId: req.actor!.userId,
        method: req.body.method,
        amountMinor: req.body.amountMinor,
        upiReference: req.body.upiReference,
        notes: req.body.notes,
      });
      sendSuccess(res, { recorded: true, collection: record }, 'Direct collection recorded', 201);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/refunds',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PAYMENTS_REFUND),
  validateBody(
    z.object({
      bookingId: objectIdSchema,
      amountMinor: z.number().int().positive(),
      reason: z.string().trim().min(3).max(300),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const idempotencyKey =
        req.header('Idempotency-Key') ?? `refund:${req.body.bookingId}:${req.body.amountMinor}`;
      const refund = await initiateRefund({
        bookingId: req.body.bookingId,
        amountMinor: req.body.amountMinor,
        reason: req.body.reason,
        adminUserId: req.actor!.userId,
        idempotencyKey,
      });
      await recordAuditLog({
        actor: req.actor,
        action: 'INITIATE_REFUND',
        resourceType: 'Refund',
        resourceId: String(refund._id),
        afterState: req.body,
      });
      sendSuccess(res, refund, 'Refund processed', 201);
    } catch (err) {
      next(err);
    }
  }
);
