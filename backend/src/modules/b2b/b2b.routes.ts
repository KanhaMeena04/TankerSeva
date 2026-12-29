import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import {
  B2B_CONTRACT_STATUSES,
  B2B_QUOTATION_STATUSES,
  PERMISSIONS,
  SUPPLIER_VERIFICATION_STATUSES,
  USER_ROLES,
} from '@tankerseva/shared-constants';
import {
  createB2BEnquirySchema,
  createB2BQuotationSchema,
  updateB2BContractStatusSchema,
} from '@tankerseva/shared-schemas';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  authenticate,
  requireAdminPermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { env } from '../../config/env.js';
import { createSignedFileToken } from '../../services/storage.service.js';
import { generateCode } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { SupplierProfileModel } from '../suppliers/supplierProfile.model.js';
import { UserModel } from '../users/user.model.js';
import {
  B2BContractModel,
  B2BEnquiryModel,
  B2BInvoiceModel,
  B2BQuotationModel,
} from './b2b.model.js';

export const b2bRouter = Router();

// Customer: submit B2B enquiry
b2bRouter.post(
  '/enquiries',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(createB2BEnquirySchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const enquiry = await B2BEnquiryModel.create({
        ...req.body,
        enquiryCode: generateCode('ENQ'),
        customerId: req.actor!.userId,
        status: B2B_CONTRACT_STATUSES.ENQUIRY_SUBMITTED,
      });
      sendSuccess(res, { ...enquiry.toObject(), id: String(enquiry._id) }, 'B2B enquiry submitted', 201);
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.get(
  '/enquiries/me',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await B2BEnquiryModel.find({ customerId: req.actor!.userId }).sort({ createdAt: -1 }).lean();
      sendSuccess(res, list.map((e) => ({ ...e, id: String(e._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.get(
  '/quotations/me',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await B2BQuotationModel.find({ customerId: req.actor!.userId }).sort({ createdAt: -1 }).lean();
      sendSuccess(res, list.map((q) => ({ ...q, id: String(q._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/quotations/:id/respond',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(
    z.object({
      action: z.enum(['ACCEPT', 'REJECT', 'NEGOTIATE']),
      remarks: z.string().trim().max(400).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const quotation = await B2BQuotationModel.findOne({
        _id: req.params.id,
        customerId: req.actor!.userId,
      });
      if (!quotation) throw new NotFoundError('B2BQuotation');

      quotation.customerRemarks = req.body.remarks;
      if (req.body.action === 'ACCEPT') {
        quotation.status = B2B_QUOTATION_STATUSES.ACCEPTED;
        await quotation.save();

        const enquiry = await B2BEnquiryModel.findById(quotation.enquiryId);
        if (enquiry) {
          enquiry.status = B2B_CONTRACT_STATUSES.ACTIVE;
          await enquiry.save();
        }

        const startDate = new Date();
        const endDate = new Date(startDate);
        endDate.setMonth(endDate.getMonth() + quotation.contractDurationMonths);

        const contract = await B2BContractModel.create({
          contractNumber: generateCode('CNT'),
          enquiryId: quotation.enquiryId,
          quotationId: quotation._id,
          customerId: quotation.customerId,
          businessName: enquiry?.businessName ?? 'Business Partner',
          waterCategory: quotation.waterCategory,
          tankerCapacityLiters: quotation.tankerCapacityLiters,
          dailyTankerCount: quotation.dailyTankerCount,
          perTankerPriceMinor: quotation.perTankerPriceMinor,
          monthlyEstimateMinor: quotation.monthlyEstimateMinor,
          startDate,
          endDate,
          status: B2B_CONTRACT_STATUSES.ACTIVE,
          agreementPdfFileKey: quotation.agreementPdfFileKey,
          agreementPdfUrl: quotation.agreementPdfUrl,
          agreementPdfName: quotation.agreementPdfName,
        });

        sendSuccess(
          res,
          { quotation: { ...quotation.toObject(), id: String(quotation._id) }, contract: { ...contract.toObject(), id: String(contract._id) } },
          'Quotation accepted and contract activated'
        );
        return;
      }

      quotation.status =
        req.body.action === 'REJECT' ? B2B_QUOTATION_STATUSES.REJECTED : B2B_QUOTATION_STATUSES.NEGOTIATION;
      await quotation.save();
      sendSuccess(res, { quotation: { ...quotation.toObject(), id: String(quotation._id) } }, 'Response recorded');
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.get(
  '/contracts/me',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await B2BContractModel.find({ customerId: req.actor!.userId }).sort({ createdAt: -1 }).lean();
      const allSupIds = Array.from(
        new Set(list.flatMap((c) => (c.allocatedSupplierIds ?? []).map((id) => String(id))))
      );
      const supProfiles =
        allSupIds.length > 0
          ? await SupplierProfileModel.find({ _id: { $in: allSupIds } })
              .select('userId businessName')
              .lean()
          : [];
      const supUserIds = supProfiles.map((s) => s.userId).filter(Boolean);
      const supUsers =
        supUserIds.length > 0
          ? await UserModel.find({ _id: { $in: supUserIds } }).select('name mobile').lean()
          : [];
      const userMap = new Map(supUsers.map((u) => [String(u._id), u]));
      const supMap = new Map(
        supProfiles.map((s) => {
          const u = userMap.get(String(s.userId));
          return [
            String(s._id),
            {
              id: String(s._id),
              businessName: s.businessName || u?.name || 'Verified Supplier',
              ownerName: u?.name || s.businessName || 'Supplier Partner',
              mobile: u?.mobile || '',
            },
          ];
        })
      );

      sendSuccess(
        res,
        list.map((c) => ({
          ...c,
          id: String(c._id),
          allocatedSuppliers: (c.allocatedSupplierIds ?? [])
            .map((id) => supMap.get(String(id)))
            .filter(Boolean),
        }))
      );
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.get(
  '/invoices/me',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await B2BInvoiceModel.find({ customerId: req.actor!.userId }).sort({ createdAt: -1 }).lean();
      sendSuccess(res, list.map((i) => ({ ...i, id: String(i._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/admin/invoices/:invoiceId/send',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const inv = await B2BInvoiceModel.findById(String(req.params.invoiceId)).lean();
      if (!inv) throw new NotFoundError('B2BInvoice');
      const { dispatchNotification } = await import('../notifications/notification.service.js');
      const { NOTIFICATION_EVENTS } = await import('@tankerseva/shared-constants');
      await dispatchNotification({
        userId: String(inv.customerId),
        event: NOTIFICATION_EVENTS.BOOKING_CONFIRMED,
        title: `Invoice ${inv.invoiceNumber} Issued`,
        body: `Your bulk supply invoice (${inv.billingPeriodLabel}) for ₹${Math.round(inv.totalAmountMinor / 100)} is ready in Contract Dashboard.`,
        data: { invoiceId: String(inv._id), invoiceNumber: inv.invoiceNumber },
      }).catch(() => undefined);
      sendSuccess(res, { sent: true }, `Invoice ${inv.invoiceNumber} sent to customer`);
    } catch (err) {
      next(err);
    }
  }
);

// Supplier: view upcoming B2B contract opportunities & submit bid
b2bRouter.get(
  '/supplier/opportunities',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor?.supplierId) {
        sendSuccess(res, []);
        return;
      }
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        sendSuccess(res, []);
        return;
      }

      const list = await B2BContractModel.find({
        status: { $in: [B2B_CONTRACT_STATUSES.ACTIVE, B2B_CONTRACT_STATUSES.PENDING_AGREEMENT] },
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      sendSuccess(res, list.map((c) => ({ ...c, id: String(c._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/supplier/opportunities/:contractId/bid',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(z.object({ proposedRateMinor: z.number().int().min(100).optional(), notes: z.string().trim().max(300).optional() })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor?.supplierId) throw new BadRequestError('Complete supplier onboarding first');
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        throw new BadRequestError('Your supplier account must be verified by Admin before bidding');
      }

      const contract = await B2BContractModel.findById(req.params.contractId);
      if (!contract) throw new NotFoundError('B2BContract');

      await recordAuditLog({
        actor: req.actor,
        action: 'SUPPLIER_CONTRACT_BID',
        resourceType: 'B2BContract',
        resourceId: String(contract._id),
        afterState: { supplierId: req.actor!.supplierId, ...req.body },
      });

      sendSuccess(
        res,
        { contractId: String(contract._id), contractNumber: contract.contractNumber, bidSubmitted: true },
        'Contract bid submitted to Admin for review',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/contracts/:id/initiate-payment',
  authenticate,
  validateBody(z.object({ amountMinor: z.number().int().min(100) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findById(req.params.id);
      if (!contract) throw new NotFoundError('B2BContract');

      const { getIntegrationConfig } = await import('../admin/settings.service.js');
      const { UserModel } = await import('../users/user.model.js');
      const { env } = await import('../../config/env.js');
      const cfg = await getIntegrationConfig();

      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
        throw new BadRequestError('Cashfree payment gateway keys are not configured in Admin Settings.');
      }

      const customer = await UserModel.findById(req.actor!.userId).lean();
      const orderId = `ts_b2b_${String(contract._id).slice(-8)}_${Date.now()}`;
      const cfBase =
        cfg.cashfreeEnv === 'sandbox'
          ? 'https://sandbox.cashfree.com/pg/orders'
          : 'https://api.cashfree.com/pg/orders';
      const orderAmountInr = Number((req.body.amountMinor / 100).toFixed(2));
      const cleanPhone =
        (customer?.mobile || '9999999999').replace(/[^\d]/g, '').slice(-10) || '9999999999';

      const cfRes = await fetch(cfBase, {
        method: 'POST',
        headers: {
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: orderAmountInr,
          order_currency: 'INR',
          customer_details: {
            customer_id: String(req.actor!.userId),
            customer_name: customer?.name || contract.businessName || 'TankerSeva Customer',
            customer_email: customer?.email || 'customer@tankerseva.com',
            customer_phone: cleanPhone,
          },
          order_meta: {
            return_url: `${env.PUBLIC_WEB_URL}/dashboard?b2b_order_id={order_id}`,
          },
        }),
      });

      if (!cfRes.ok) {
        const errText = await cfRes.text();
        throw new BadRequestError(`Cashfree order failed: ${errText}`);
      }
      const cfData = (await cfRes.json()) as { payment_session_id?: string };
      if (!cfData.payment_session_id) {
        throw new BadRequestError('Cashfree did not return a payment session ID.');
      }

      sendSuccess(res, {
        orderId,
        paymentSessionId: cfData.payment_session_id,
        cashfreeEnv: cfg.cashfreeEnv === 'sandbox' ? 'sandbox' : 'production',
        amountMinor: req.body.amountMinor,
      });
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/contracts/:id/verify-payment',
  authenticate,
  validateBody(z.object({ orderId: z.string().min(5), amountMinor: z.number().int().min(100) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findById(req.params.id);
      if (!contract) throw new NotFoundError('B2BContract');

      const { getIntegrationConfig } = await import('../admin/settings.service.js');
      const cfg = await getIntegrationConfig();
      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
        throw new BadRequestError('Cashfree payment gateway keys are not configured.');
      }

      const cfBase =
        cfg.cashfreeEnv === 'sandbox'
          ? 'https://sandbox.cashfree.com/pg/orders'
          : 'https://api.cashfree.com/pg/orders';
      const cfRes = await fetch(`${cfBase}/${encodeURIComponent(req.body.orderId)}`, {
        method: 'GET',
        headers: {
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
        },
      });
      if (!cfRes.ok) {
        throw new BadRequestError('Unable to verify Cashfree payment status.');
      }
      const cfOrder = (await cfRes.json()) as { order_status?: string };
      if (cfOrder.order_status !== 'PAID') {
        throw new BadRequestError(`Payment not completed yet (status: ${cfOrder.order_status || 'PENDING'}).`);
      }

      const required =
        contract.advanceRequiredMinor > 0
          ? contract.advanceRequiredMinor
          : Math.round((contract.monthlyEstimateMinor * (contract.advancePercent || 30)) / 100);

      contract.advanceRequiredMinor = required;
      contract.advancePaidMinor = (contract.advancePaidMinor || 0) + req.body.amountMinor;
      contract.advancePaidAt = new Date();
      contract.detailsUnlocked = contract.advancePaidMinor >= required;
      await contract.save();

      if (contract.advancePaidMinor >= contract.monthlyEstimateMinor) {
        await B2BInvoiceModel.updateMany(
          { contractId: contract._id, status: { $ne: 'PAID' } },
          { $set: { status: 'PAID', paidAt: new Date() } }
        );
      }

      sendSuccess(
        res,
        {
          contractId: String(contract._id),
          advanceRequiredMinor: contract.advanceRequiredMinor,
          advancePaidMinor: contract.advancePaidMinor,
          detailsUnlocked: contract.detailsUnlocked,
        },
        'Cashfree payment verified and recorded!'
      );
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/contracts/:id/pay-advance',
  authenticate,
  validateBody(z.object({ amountMinor: z.number().int().min(100) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findById(req.params.id);
      if (!contract) throw new NotFoundError('B2BContract');

      const required =
        contract.advanceRequiredMinor > 0
          ? contract.advanceRequiredMinor
          : Math.round((contract.monthlyEstimateMinor * (contract.advancePercent || 20)) / 100);

      contract.advanceRequiredMinor = required;
      contract.advancePaidMinor = (contract.advancePaidMinor || 0) + req.body.amountMinor;
      contract.advancePaidAt = new Date();
      contract.detailsUnlocked = contract.advancePaidMinor >= required;
      await contract.save();

      if (contract.advancePaidMinor >= contract.monthlyEstimateMinor) {
        await B2BInvoiceModel.updateMany(
          { contractId: contract._id, status: { $ne: 'PAID' } },
          { $set: { status: 'PAID', paidAt: new Date() } }
        );
      }

      sendSuccess(
        res,
        {
          contractId: String(contract._id),
          advanceRequiredMinor: contract.advanceRequiredMinor,
          advancePaidMinor: contract.advancePaidMinor,
          detailsUnlocked: contract.detailsUnlocked,
        },
        contract.detailsUnlocked
          ? 'Advance payment received. Contract details unlocked!'
          : 'Partial advance recorded.'
      );
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/admin/enquiries/:enquiryId/push-to-bid',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(
    z.object({
      agreementTitle: z.string().optional(),
      agreementPdfUrl: z.string().optional(),
      basePriceMinor: z.number().int().min(100).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const enquiry = await B2BEnquiryModel.findById(String(req.params.enquiryId));
      if (!enquiry) throw new NotFoundError('B2BEnquiry');
      const updated = await B2BEnquiryModel.findByIdAndUpdate(
        enquiry._id,
        {
          $set: {
            status: 'QUOTED',
            pushedToQuickBid: true,
            quickBidAgreementTitle: req.body.agreementTitle || 'B2B Quick Bid Agreement',
            quickBidAgreementPdfUrl: req.body.agreementPdfUrl || undefined,
            quickBidBasePriceMinor: req.body.basePriceMinor || 0,
            pushedToQuickBidAt: new Date(),
          },
        },
        { new: true }
      );
      sendSuccess(
        res,
        { ...updated?.toObject(), id: String(enquiry._id) },
        'B2B enquiry pushed to Quick Bid auction with agreement'
      );
    } catch (err) {
      next(err);
    }
  }
);

// Admin B2B Management
b2bRouter.get(
  '/admin/enquiries',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await B2BEnquiryModel.find().sort({ createdAt: -1 }).lean();
      sendSuccess(res, list.map((e) => ({ ...e, id: String(e._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/admin/quotations',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(createB2BQuotationSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const enquiry = await B2BEnquiryModel.findById(req.body.enquiryId);
      if (!enquiry) throw new NotFoundError('B2BEnquiry');

      let resolvedPdfUrl: string | undefined = req.body.agreementPdfUrl;
      if (!resolvedPdfUrl && req.body.agreementPdfFileKey) {
        const key = String(req.body.agreementPdfFileKey).trim();
        resolvedPdfUrl = /^https?:\/\//i.test(key)
          ? key
          : `/api/${env.API_VERSION}/uploads/file/${createSignedFileToken(key)}`;
      }

      const quotation = await B2BQuotationModel.create({
        ...req.body,
        agreementPdfUrl: resolvedPdfUrl,
        quotationCode: generateCode('QTN'),
        customerId: enquiry.customerId,
        validUntil: new Date(req.body.validUntil),
        status: B2B_QUOTATION_STATUSES.SENT,
        createdBy: req.actor!.userId,
      });

      enquiry.status = B2B_CONTRACT_STATUSES.QUOTATION_SENT;
      await enquiry.save();

      await recordAuditLog({
        actor: req.actor,
        action: 'CREATE_B2B_QUOTATION',
        resourceType: 'B2BQuotation',
        resourceId: String(quotation._id),
      });

      sendSuccess(res, { ...quotation.toObject(), id: String(quotation._id) }, 'Quotation sent', 201);
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.get(
  '/admin/contracts',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await B2BContractModel.find().sort({ createdAt: -1 }).lean();
      sendSuccess(res, list.map((c) => ({ ...c, id: String(c._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.patch(
  '/admin/contracts/:id',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(updateB2BContractStatusSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true }
      );
      if (!contract) throw new NotFoundError('B2BContract');
      sendSuccess(res, { ...contract.toObject(), id: String(contract._id) }, 'Contract updated');
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/admin/invoices',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PAYMENTS_READ),
  validateBody(
    z.object({
      contractId: z.string(),
      billingPeriodLabel: z.string().trim().min(2),
      totalDeliveries: z.number().int().min(0),
      subtotalMinor: z.number().int().min(0),
      taxMinor: z.number().int().min(0).default(0),
      dueDate: z.string(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findById(req.body.contractId);
      if (!contract) throw new NotFoundError('B2BContract');
      const invoice = await B2BInvoiceModel.create({
        invoiceNumber: generateCode('INV'),
        contractId: contract._id,
        customerId: contract.customerId,
        businessName: contract.businessName,
        billingPeriodLabel: req.body.billingPeriodLabel,
        totalDeliveries: req.body.totalDeliveries,
        subtotalMinor: req.body.subtotalMinor,
        taxMinor: req.body.taxMinor,
        totalAmountMinor: req.body.subtotalMinor + req.body.taxMinor,
        dueDate: new Date(req.body.dueDate),
      });
      sendSuccess(res, { ...invoice.toObject(), id: String(invoice._id) }, 'B2B Invoice generated', 201);
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.get(
  '/admin/invoices',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PAYMENTS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const list = await B2BInvoiceModel.find().sort({ createdAt: -1 }).lean();
      sendSuccess(res, list.map((i) => ({ ...i, id: String(i._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/admin/invoices/:invoiceId/send',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const inv = await B2BInvoiceModel.findById(String(req.params.invoiceId)).lean();
      if (!inv) throw new NotFoundError('B2BInvoice');
      const { dispatchNotification } = await import('../notifications/notification.service.js');
      const { NOTIFICATION_EVENTS } = await import('@tankerseva/shared-constants');
      await dispatchNotification({
        userId: String(inv.customerId),
        event: NOTIFICATION_EVENTS.BOOKING_CONFIRMED,
        title: `Invoice ${inv.invoiceNumber} Issued`,
        body: `Your bulk supply invoice (${inv.billingPeriodLabel}) for ₹${Math.round(inv.totalAmountMinor / 100)} is ready in Contract Dashboard.`,
        data: { invoiceId: String(inv._id), invoiceNumber: inv.invoiceNumber },
      }).catch(() => undefined);
      sendSuccess(res, { sent: true }, `Invoice ${inv.invoiceNumber} sent to customer`);
    } catch (err) {
      next(err);
    }
  }
);

// Supplier: view upcoming B2B contract opportunities & submit bid
b2bRouter.get(
  '/supplier/opportunities',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor?.supplierId) {
        sendSuccess(res, []);
        return;
      }
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        sendSuccess(res, []);
        return;
      }

      const list = await B2BContractModel.find({
        status: { $in: [B2B_CONTRACT_STATUSES.ACTIVE, B2B_CONTRACT_STATUSES.PENDING_AGREEMENT] },
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      sendSuccess(res, list.map((c) => ({ ...c, id: String(c._id) })));
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/supplier/opportunities/:contractId/bid',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(z.object({ proposedRateMinor: z.number().int().min(100).optional(), notes: z.string().trim().max(300).optional() })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor?.supplierId) throw new BadRequestError('Complete supplier onboarding first');
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        throw new BadRequestError('Your supplier account must be verified by Admin before bidding');
      }

      const contract = await B2BContractModel.findById(req.params.contractId);
      if (!contract) throw new NotFoundError('B2BContract');

      await recordAuditLog({
        actor: req.actor,
        action: 'SUPPLIER_CONTRACT_BID',
        resourceType: 'B2BContract',
        resourceId: String(contract._id),
        afterState: { supplierId: req.actor!.supplierId, ...req.body },
      });

      sendSuccess(
        res,
        { contractId: String(contract._id), contractNumber: contract.contractNumber, bidSubmitted: true },
        'Contract bid submitted to Admin for review',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/contracts/:id/initiate-payment',
  authenticate,
  validateBody(z.object({ amountMinor: z.number().int().min(100) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findById(req.params.id);
      if (!contract) throw new NotFoundError('B2BContract');

      const { getIntegrationConfig } = await import('../admin/settings.service.js');
      const { UserModel } = await import('../users/user.model.js');
      const { env } = await import('../../config/env.js');
      const cfg = await getIntegrationConfig();

      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
        throw new BadRequestError('Cashfree payment gateway keys are not configured in Admin Settings.');
      }

      const customer = await UserModel.findById(req.actor!.userId).lean();
      const orderId = `ts_b2b_${String(contract._id).slice(-8)}_${Date.now()}`;
      const cfBase =
        cfg.cashfreeEnv === 'sandbox'
          ? 'https://sandbox.cashfree.com/pg/orders'
          : 'https://api.cashfree.com/pg/orders';
      const orderAmountInr = Number((req.body.amountMinor / 100).toFixed(2));
      const cleanPhone =
        (customer?.mobile || '9999999999').replace(/[^\d]/g, '').slice(-10) || '9999999999';

      const cfRes = await fetch(cfBase, {
        method: 'POST',
        headers: {
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: orderAmountInr,
          order_currency: 'INR',
          customer_details: {
            customer_id: String(req.actor!.userId),
            customer_name: customer?.name || contract.businessName || 'TankerSeva Customer',
            customer_email: customer?.email || 'customer@tankerseva.com',
            customer_phone: cleanPhone,
          },
          order_meta: {
            return_url: `${env.PUBLIC_WEB_URL}/dashboard?b2b_order_id={order_id}`,
          },
        }),
      });

      if (!cfRes.ok) {
        const errText = await cfRes.text();
        throw new BadRequestError(`Cashfree order failed: ${errText}`);
      }
      const cfData = (await cfRes.json()) as { payment_session_id?: string };
      if (!cfData.payment_session_id) {
        throw new BadRequestError('Cashfree did not return a payment session ID.');
      }

      sendSuccess(res, {
        orderId,
        paymentSessionId: cfData.payment_session_id,
        cashfreeEnv: cfg.cashfreeEnv === 'sandbox' ? 'sandbox' : 'production',
        amountMinor: req.body.amountMinor,
      });
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/contracts/:id/verify-payment',
  authenticate,
  validateBody(z.object({ orderId: z.string().min(5), amountMinor: z.number().int().min(100) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findById(req.params.id);
      if (!contract) throw new NotFoundError('B2BContract');

      const { getIntegrationConfig } = await import('../admin/settings.service.js');
      const cfg = await getIntegrationConfig();
      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
        throw new BadRequestError('Cashfree payment gateway keys are not configured.');
      }

      const cfBase =
        cfg.cashfreeEnv === 'sandbox'
          ? 'https://sandbox.cashfree.com/pg/orders'
          : 'https://api.cashfree.com/pg/orders';
      const cfRes = await fetch(`${cfBase}/${encodeURIComponent(req.body.orderId)}`, {
        method: 'GET',
        headers: {
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
        },
      });
      if (!cfRes.ok) {
        throw new BadRequestError('Unable to verify Cashfree payment status.');
      }
      const cfOrder = (await cfRes.json()) as { order_status?: string };
      if (cfOrder.order_status !== 'PAID') {
        throw new BadRequestError(`Payment not completed yet (status: ${cfOrder.order_status || 'PENDING'}).`);
      }

      const required =
        contract.advanceRequiredMinor > 0
          ? contract.advanceRequiredMinor
          : Math.round((contract.monthlyEstimateMinor * (contract.advancePercent || 30)) / 100);

      contract.advanceRequiredMinor = required;
      contract.advancePaidMinor = (contract.advancePaidMinor || 0) + req.body.amountMinor;
      contract.advancePaidAt = new Date();
      contract.detailsUnlocked = contract.advancePaidMinor >= required;
      await contract.save();

      if (contract.advancePaidMinor >= contract.monthlyEstimateMinor) {
        await B2BInvoiceModel.updateMany(
          { contractId: contract._id, status: { $ne: 'PAID' } },
          { $set: { status: 'PAID', paidAt: new Date() } }
        );
      }

      sendSuccess(
        res,
        {
          contractId: String(contract._id),
          advanceRequiredMinor: contract.advanceRequiredMinor,
          advancePaidMinor: contract.advancePaidMinor,
          detailsUnlocked: contract.detailsUnlocked,
        },
        'Cashfree payment verified and recorded!'
      );
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/contracts/:id/pay-advance',
  authenticate,
  validateBody(z.object({ amountMinor: z.number().int().min(100) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const contract = await B2BContractModel.findById(req.params.id);
      if (!contract) throw new NotFoundError('B2BContract');

      const required =
        contract.advanceRequiredMinor > 0
          ? contract.advanceRequiredMinor
          : Math.round((contract.monthlyEstimateMinor * (contract.advancePercent || 20)) / 100);

      contract.advanceRequiredMinor = required;
      contract.advancePaidMinor = (contract.advancePaidMinor || 0) + req.body.amountMinor;
      contract.advancePaidAt = new Date();
      contract.detailsUnlocked = contract.advancePaidMinor >= required;
      await contract.save();

      if (contract.advancePaidMinor >= contract.monthlyEstimateMinor) {
        await B2BInvoiceModel.updateMany(
          { contractId: contract._id, status: { $ne: 'PAID' } },
          { $set: { status: 'PAID', paidAt: new Date() } }
        );
      }

      sendSuccess(
        res,
        {
          contractId: String(contract._id),
          advanceRequiredMinor: contract.advanceRequiredMinor,
          advancePaidMinor: contract.advancePaidMinor,
          detailsUnlocked: contract.detailsUnlocked,
        },
        contract.detailsUnlocked
          ? 'Advance payment received. Contract details unlocked!'
          : 'Partial advance recorded.'
      );
    } catch (err) {
      next(err);
    }
  }
);

b2bRouter.post(
  '/admin/enquiries/:enquiryId/push-to-bid',
  authenticate,
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(
    z.object({
      agreementTitle: z.string().optional(),
      agreementPdfUrl: z.string().optional(),
      basePriceMinor: z.number().int().min(100).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const enquiry = await B2BEnquiryModel.findById(String(req.params.enquiryId));
      if (!enquiry) throw new NotFoundError('B2BEnquiry');
      const updated = await B2BEnquiryModel.findByIdAndUpdate(
        enquiry._id,
        {
          $set: {
            status: 'QUOTED',
            pushedToQuickBid: true,
            quickBidAgreementTitle: req.body.agreementTitle || 'B2B Quick Bid Agreement',
            quickBidAgreementPdfUrl: req.body.agreementPdfUrl || undefined,
            quickBidBasePriceMinor: req.body.basePriceMinor || 0,
            pushedToQuickBidAt: new Date(),
          },
        },
        { new: true }
      );
      sendSuccess(
        res,
        { ...updated?.toObject(), id: String(enquiry._id) },
        'B2B enquiry pushed to Quick Bid auction with agreement'
      );
    } catch (err) {
      next(err);
    }
  }
);
