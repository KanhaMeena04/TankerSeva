import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import QRCode from 'qrcode';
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
import { getIntegrationConfig, getInvoiceConfig } from '../admin/settings.service.js';
import { CustomerProfileModel } from '../customers/customerProfile.model.js';
import { UserModel } from '../users/user.model.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { PaymentTransactionModel } from './paymentTransaction.model.js';
import {
  createPaymentOrder,
  initiateRefund,
  recordDirectSupplierCollection,
  verifyCashfreeOrder,
  verifyCashfreeOrderByGatewayId,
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

paymentRouter.get('/payments/cashfree/return', async (req: Request, res: Response) => {
  const orderId = typeof req.query.order_id === 'string' ? req.query.order_id.trim() : '';
  const bookingId = typeof req.query.bookingId === 'string' ? req.query.bookingId.trim() : '';
  let verified = false;
  let statusMessage = 'Checking payment status...';
  let isAdvance = true;

  if (orderId) {
    try {
      const verifyRes = await verifyCashfreeOrderByGatewayId(orderId);
      verified = true;
      isAdvance =
        (verifyRes?.transaction as { purpose?: string } | undefined)?.purpose !== 'BALANCE';
      statusMessage = 'Payment confirmed! Returning you to TankerSeva...';
    } catch (err) {
      statusMessage = err instanceof Error ? err.message : 'Payment pending verification.';
    }
  }

  const targetRoute = verified && isAdvance ? 'tracking' : 'booking';
  const appDeepLink = bookingId
    ? `tankerseva-customer://${targetRoute}/${encodeURIComponent(bookingId)}`
    : 'tankerseva-customer://';
  const playStoreUrl =
    'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.customer';
  const androidIntentUrl = bookingId
    ? `intent://${targetRoute}/${encodeURIComponent(bookingId)}#Intent;scheme=tankerseva-customer;package=in.fouroclocktechnologies.tankerseva.customer;S.browser_fallback_url=${encodeURIComponent(playStoreUrl)};end`
    : `intent://#Intent;scheme=tankerseva-customer;package=in.fouroclocktechnologies.tankerseva.customer;S.browser_fallback_url=${encodeURIComponent(playStoreUrl)};end`;
  const webFallback = bookingId
    ? `${env.PUBLIC_WEB_URL.replace(/\/$/, '')}/${verified && isAdvance ? 'tracking' : 'bookings'}/${encodeURIComponent(bookingId)}`
    : env.PUBLIC_WEB_URL;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TankerSeva Payment</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #F6E9C8; color: #0F2752; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #FFFDF7; border: 1px solid #E5D2A4; border-radius: 20px; padding: 28px 24px; max-width: 400px; width: 100%; text-align: center; box-shadow: 0 10px 30px rgba(15,39,82,0.08); }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 700; background: ${verified ? '#DCFCE7' : '#FEF3C7'}; color: ${verified ? '#166534' : '#92400E'}; margin-bottom: 12px; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 13px; color: #475569; margin: 0 0 20px; line-height: 1.5; }
    .btn { display: block; background: #0F2752; color: #fff; text-decoration: none; font-weight: 700; padding: 13px 18px; border-radius: 12px; font-size: 14px; margin-bottom: 10px; }
    .sub { display: inline-block; color: #0F2752; font-size: 12px; font-weight: 600; text-decoration: underline; margin: 4px 8px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${verified ? 'PAYMENT CONFIRMED' : 'PAYMENT STATUS'}</div>
    <h1>${verified ? 'Booking Confirmed!' : 'Payment Processing'}</h1>
    <p>${statusMessage}</p>
    <a id="open-app-btn" class="btn" href="${appDeepLink}">Open TankerSeva App</a>
    <div>
      <a class="sub" href="${playStoreUrl}">Google Play Store</a>
      <a class="sub" href="${webFallback}">Continue on Website</a>
    </div>
  </div>
  <script>
    (function () {
      var isAndroid = /Android/i.test(navigator.userAgent || '');
      var target = isAndroid ? ${JSON.stringify(androidIntentUrl)} : ${JSON.stringify(appDeepLink)};
      var btn = document.getElementById('open-app-btn');
      if (btn) btn.setAttribute('href', target);
      setTimeout(function () { window.location.href = target; }, 350);
    })();
  </script>
</body>
</html>`);
});

paymentRouter.post(
  '/payments/sandbox-complete',
  authenticate,
  validateBody(z.object({ transactionId: objectIdSchema })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { env } = await import('../../config/env.js');
      if (env.NODE_ENV === 'production') {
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
    const cfSignature = req.header('x-webhook-signature');
    const cfTimestamp = req.header('x-webhook-timestamp');
    const rzpSignature = req.header('x-razorpay-signature');
    const rawBody = JSON.stringify(req.body);

    if (cfSignature && cfTimestamp) {
      const cfg = await getIntegrationConfig();
      const secret = cfg.cashfreeWebhookSecret || cfg.cashfreeSecretKey;
      if (!secret) {
        throw new UnauthorizedError('Cashfree webhook secret not configured');
      }
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${cfTimestamp}${rawBody}`)
        .digest('base64');
      if (expected !== cfSignature) {
        throw new UnauthorizedError('Invalid Cashfree webhook signature');
      }

      const cfOrderId = req.body?.data?.order?.order_id as string | undefined;
      const cfPayStatus = req.body?.data?.payment?.payment_status as string | undefined;
      const eventId = (req.body?.data?.payment?.cf_payment_id as string | undefined) || req.header('x-idempotency-key');
      if (eventId) {
        const duplicate = await PaymentTransactionModel.exists({ webhookEventId: String(eventId) });
        if (duplicate) {
          sendSuccess(res, { processed: true, idempotent: true });
          return;
        }
      }

      if (cfOrderId && cfPayStatus === 'SUCCESS') {
        const tx = await PaymentTransactionModel.findOne({ gatewayOrderId: cfOrderId });
        if (tx) {
          if (eventId && !tx.webhookEventId) {
            tx.webhookEventId = String(eventId);
            await tx.save();
          }
          await verifyCashfreeOrder(String(tx._id)).catch(() => {});
        }
      }

      sendSuccess(res, { processed: true, provider: 'cashfree' });
      return;
    }

    if (!rzpSignature || !verifyWebhookHmac(rawBody, rzpSignature)) {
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
      const [bookings, paidBookings] = await Promise.all([
        bookingIds.length > 0
          ? BookingModel.find({ _id: { $in: bookingIds } })
              .select('bookingCode waterCategory totalAmountMinor advancePaidMinor remainingPaidMinor deliveryAddress')
              .lean()
          : Promise.resolve([]),
        BookingModel.find({
          customerId: req.actor!.userId,
          $or: [
            { advancePaidMinor: { $gt: 0 } },
            { remainingPaidMinor: { $gt: 0 } },
            { status: 'COMPLETED' },
          ],
        })
          .select('bookingCode waterCategory totalAmountMinor advancePaidMinor remainingPaidMinor paymentCollectionMethod deliveryAddress updatedAt createdAt')
          .sort({ updatedAt: -1 })
          .limit(30)
          .lean(),
      ]);
      const bookingMap = new Map(bookings.map((b) => [String(b._id), b]));
      const coveredBookingIds = new Set(bookingIds);

      const txEntries = txs.map((t) => {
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
      });

      const directBookingEntries = paidBookings
        .filter((bk) => !coveredBookingIds.has(String(bk._id)))
        .map((bk) => {
          const paidAmt = (bk.advancePaidMinor || 0) + (bk.remainingPaidMinor || 0) || bk.totalAmountMinor;
          const token = createSignedFileToken(String(bk._id));
          const payMethod = (bk as { paymentCollectionMethod?: string }).paymentCollectionMethod;
          return {
            id: `bk-${String(bk._id)}`,
            bookingId: String(bk._id),
            amountMinor: paidAmt,
            status: 'CAPTURED',
            purpose: payMethod === 'CASH_ON_DELIVERY' || bk.bookingCode?.startsWith('BID-') ? 'DELIVERY_PAYMENT' : 'BOOKING_SETTLED',
            provider: payMethod || 'DIRECT',
            createdAt: bk.updatedAt || bk.createdAt,
            invoiceNumber: `INV-${bk.bookingCode}`,
            invoiceUrl: `/api/${env.API_VERSION}/payments/invoice/${token}`,
            booking: {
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
            },
          };
        });

      sendSuccess(res, [...txEntries, ...directBookingEntries]);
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
    const [user, customerProf, bookingItems, invoiceCfg] = await Promise.all([
      customerId ? UserModel.findById(customerId).select('name mobile email').lean() : Promise.resolve(null),
      customerId ? CustomerProfileModel.findOne({ userId: customerId }).select('customerCode').lean() : Promise.resolve(null),
      booking ? BookingItemModel.find({ bookingId: booking._id }).lean() : Promise.resolve([]),
      getInvoiceConfig(),
    ]);
    const invoiceIdSource = booking?._id ?? tx?._id ?? rawId;
    const invoiceNo = `${invoiceCfg.invoicePrefix}${String(invoiceIdSource).slice(-6).toUpperCase()}`;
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
    const playStoreUrl = invoiceCfg.invoiceQrUrl;
    const qrSvg = invoiceCfg.invoiceShowQr
      ? await QRCode.toString(playStoreUrl, {
          type: 'svg',
          margin: 1,
          width: 96,
          color: { dark: '#0F172A', light: '#FFFFFF' },
        }).catch(() => '')
      : '';

    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=820, initial-scale=0.44, maximum-scale=2.0, user-scalable=yes" />
<title>TankerSeva Tax Invoice ${invoiceNo}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; background: #FFFFFF; margin: 0; padding: 12px; color: #0F172A; font-size: 11px; }
  .a4 { width: 100%; max-width: 780px; margin: 0 auto; background: #FFFFFF; }
  .topBanner { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 700; margin-bottom: 6px; padding: 0 2px; }
  .sheet { border: 1.5px solid #0F172A; width: 100%; }
  .row { display: flex; border-bottom: 1px solid #0F172A; }
  .row:last-child { border-bottom: none; }
  .cell { padding: 7px 9px; border-right: 1px solid #0F172A; }
  .cell:last-child { border-right: none; }
  .hdrGrid { display: grid; grid-template-columns: 1.25fr 0.75fr 110px; border-bottom: 1px solid #0F172A; }
  .qrBox { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 6px; text-align: center; }
  .qrBox svg { width: 88px; height: 88px; display: block; }
  .metaRow { display: grid; grid-template-columns: 1fr 1fr; border-bottom: 1px solid #0F172A; }
  .lbl { font-size: 9.5px; color: #475569; text-transform: uppercase; font-weight: 700; margin-bottom: 2px; }
  .bold { font-weight: 700; color: #0F172A; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border-right: 1px solid #0F172A; border-bottom: 1px solid #0F172A; padding: 7px 8px; text-align: left; vertical-align: top; }
  th:last-child, td:last-child { border-right: none; }
  th { background: #F1F5F9; font-weight: 800; font-size: 10.5px; text-transform: uppercase; }
  .num { text-align: right; white-space: nowrap; }
  .wordsRow { padding: 7px 9px; border-bottom: 1px solid #0F172A; font-size: 11px; }
  .signGrid { display: grid; grid-template-columns: 1.3fr 0.7fr; }
  .signRight { padding: 8px 10px; display: flex; flex-direction: column; justify-content: space-between; text-align: right; min-height: 78px; }
  .footerNote { text-align: center; font-size: 9.5px; color: #475569; margin-top: 6px; }
</style>
</head>
<body>
  <div class="a4">
    <div class="topBanner">
      <span>Tax Invoice</span>
      <span>(ORIGINAL FOR RECIPIENT)</span>
      <span>e-Invoice · ${esc(invoiceCfg.invoiceCompanyName)}</span>
    </div>

    <div class="sheet">
      <!-- Seller + Invoice Meta + QR -->
      <div class="hdrGrid">
        <div class="cell">
          <div style="font-size:15px;font-weight:900;color:#123456;">${esc(invoiceCfg.invoiceCompanyName)}</div>
          <div style="margin-top:3px;line-height:1.45;color:#334155;">
            ${esc(invoiceCfg.invoiceTagline)}<br/>
            ${esc(invoiceCfg.invoiceAddress)}<br/>
            ${invoiceCfg.invoiceGstin ? `GSTIN: ${esc(invoiceCfg.invoiceGstin)} ` : ''}${invoiceCfg.invoicePan ? `· PAN: ${esc(invoiceCfg.invoicePan)}<br/>` : invoiceCfg.invoiceGstin ? '<br/>' : ''}
            Support: ${esc(invoiceCfg.invoiceSupportEmail)} · ${esc(invoiceCfg.invoiceSupportPhone)}<br/>
            ${esc(invoiceCfg.invoiceWebsite)}
          </div>
        </div>
        <div class="cell" style="padding:0;">
          <div style="padding:6px 8px;border-bottom:1px solid #0F172A;">
            <div class="lbl">Invoice No.</div>
            <div class="bold">${esc(invoiceNo)}</div>
          </div>
          <div style="padding:6px 8px;border-bottom:1px solid #0F172A;">
            <div class="lbl">Order / Booking ID</div>
            <div class="bold">#${esc(booking?.bookingCode || '-')}</div>
          </div>
          <div style="padding:6px 8px;">
            <div class="lbl">Invoice Date</div>
            <div class="bold">${esc(paidAt)}</div>
          </div>
        </div>
        <div class="qrBox">
          ${qrSvg}
          ${invoiceCfg.invoiceShowQr ? '<div style="font-size:8px;font-weight:700;margin-top:2px;">Scan App QR</div>' : ''}
        </div>
      </div>

      <!-- Bill To & Deliver To -->
      <div class="metaRow">
        <div class="cell">
          <div class="lbl">Buyer (Bill To)</div>
          <div class="bold">${esc(user?.name || booking?.deliveryAddress?.contactName || 'Customer')}${customerProf?.customerCode ? ` (${esc(customerProf.customerCode)})` : ''}</div>
          <div style="margin-top:2px;line-height:1.4;">
            Phone: ${esc(user?.mobile || booking?.deliveryAddress?.contactMobile || '-')}<br/>
            ${user?.email ? `Email: ${esc(user.email)}<br/>` : ''}
            Payment Mode: ${esc(tx?.provider || 'CASHFREE')} (${esc(tx?.gatewayOrderId || String(tx?._id || invoiceIdSource).slice(-8))})
          </div>
        </div>
        <div class="cell">
          <div class="lbl">Consignee (Deliver To)</div>
          <div class="bold">${esc(booking?.deliveryAddress?.contactName || user?.name || 'Customer')}</div>
          <div style="margin-top:2px;line-height:1.4;">
            ${esc(addr)}<br/>
            Phone: ${esc(booking?.deliveryAddress?.contactMobile || user?.mobile || '-')}<br/>
            Status: <strong>${esc(balanceMinor === 0 ? 'PAID IN FULL' : 'ADVANCE PAID')}</strong>
          </div>
        </div>
      </div>

      <!-- Items Table -->
      <table>
        <thead>
          <tr>
            <th style="width:32px;">Sl</th>
            <th>Description of Service</th>
            <th style="width:74px;">Type</th>
            <th class="num" style="width:82px;">Base Rate</th>
            <th class="num" style="width:80px;">Platform Fee</th>
            <th class="num" style="width:72px;">GST</th>
            <th class="num" style="width:92px;">Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1</td>
            <td>
              <strong>${esc(booking?.waterCategory || 'WATER')} Water Tanker Supply</strong><br/>
              <span style="color:#475569;font-size:10px;">Verified tanker dispatch with 4-digit Gate PIN</span>
            </td>
            <td>${esc(booking?.bookingType || 'INSTANT')}</td>
            <td class="num">₹${fmt(taxableMinor)}</td>
            <td class="num">₹${fmt(platformFeeMinor)}</td>
            <td class="num">₹${fmt(gstMinor)}</td>
            <td class="num bold">₹${fmt(totalMinor)}</td>
          </tr>
          <tr style="background:#F8FAFC;">
            <td colspan="3" class="bold" style="text-align:right;">Total</td>
            <td class="num bold">₹${fmt(taxableMinor)}</td>
            <td class="num bold">₹${fmt(platformFeeMinor)}</td>
            <td class="num bold">₹${fmt(gstMinor)}</td>
            <td class="num bold">₹${fmt(totalMinor)}</td>
          </tr>
        </tbody>
      </table>

      <!-- Amount in Words -->
      <div class="wordsRow">
        <span class="lbl">Amount Chargeable (in words): </span>
        <span class="bold">Indian Rupees ${esc(amountToWords(totalMinor / 100))}</span>
      </div>

      <!-- Tax & Payment Summary Table -->
      <table>
        <thead>
          <tr>
            <th>Taxable Value</th>
            <th class="num">Platform Fee</th>
            <th class="num">CGST + SGST</th>
            <th class="num">Total Invoice Value</th>
            <th class="num">Paid Amount</th>
            <th class="num">Balance Due</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="bold">₹${fmt(taxableMinor)}</td>
            <td class="num">₹${fmt(platformFeeMinor)}</td>
            <td class="num">₹${fmt(gstMinor)}</td>
            <td class="num bold">₹${fmt(totalMinor)}</td>
            <td class="num bold" style="color:#047857;">₹${fmt(paidMinor)}</td>
            <td class="num bold" style="color:#B45309;">₹${fmt(balanceMinor)}</td>
          </tr>
        </tbody>
      </table>

      <!-- Declaration & Signatory -->
      <div class="signGrid">
        <div class="cell" style="font-size:10px;line-height:1.45;color:#334155;">
          <div class="lbl">Declaration</div>
          ${esc(invoiceCfg.invoiceDeclaration)}
        </div>
        <div class="signRight">
          <div style="font-size:10px;font-weight:700;">${esc(invoiceCfg.invoiceSignatoryLabel)}</div>
          <div style="font-size:10px;color:#475569;border-top:1px solid #94A3B8;padding-top:3px;">Authorised Signatory</div>
        </div>
      </div>
    </div>
    <div class="footerNote">This is a Computer Generated Tax Invoice</div>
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
