import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { B2B_CONTRACT_STATUSES, B2B_WATER_CATEGORIES, USER_ROLES } from '@tankerseva/shared-constants';
import { B2BContractModel, B2BInvoiceModel } from '../b2b/b2b.model.js';
import { mobileSchema, objectIdSchema } from '@tankerseva/shared-schemas';
import { authenticate, requireRoles, type AuthenticatedRequest } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { generateCode } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { CityModel } from '../cities/city.model.js';
import { getPublicTankerCatalog } from '../pricing/pricing.service.js';
import { SocietyPlanRequestModel, type ISocietyPlanRequest } from './societyPlanRequest.model.js';
import {
  getOrCreateSocietyProgramConfig,
  type ISocietyProgramPackage,
} from './societyProgramConfig.model.js';

export const societyRouter = Router();

// Public dynamic Society Program configuration + live DB rates
societyRouter.get(
  '/program',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const cityId = typeof req.query.cityId === 'string' && req.query.cityId ? req.query.cityId : undefined;
      const [programDoc, catalog] = await Promise.all([
        getOrCreateSocietyProgramConfig(),
        getPublicTankerCatalog({ cityId }),
      ]);
      const program = programDoc.toObject();
      const rateByCap = new Map(catalog.tankers.map((t) => [t.capacityLiters, t.fullTotalMinor]));
      const fallbackRate = catalog.tankers[catalog.tankers.length - 1]?.fullTotalMinor ?? 0;

      const liveRatesByCapacity: Record<string, { standardUnitMinor: number; discountedUnitMinor: number }> = {};
      for (const cap of program.allowedCapacitiesLiters) {
        const standardUnitMinor = rateByCap.get(cap) ?? fallbackRate;
        const discountedUnitMinor = Math.round(
          standardUnitMinor * (1 - (program.societyDiscountPercent ?? 0) / 100)
        );
        liveRatesByCapacity[String(cap)] = { standardUnitMinor, discountedUnitMinor };
      }

      const enrichedPackages = ((program.packages ?? []) as ISocietyProgramPackage[])
        .filter((p) => p.isActive)
        .map((pkg) => {
          const standardUnitPriceMinor = rateByCap.get(pkg.capacityLiters) ?? fallbackRate;
          const discountedUnitPriceMinor = Math.round(
            standardUnitPriceMinor * (1 - (pkg.discountPercent ?? program.societyDiscountPercent ?? 0) / 100)
          );
          const monthlyTrips = pkg.deliveriesPerWeek * 4 * pkg.tankersPerDelivery;
          return {
            ...pkg,
            standardUnitPriceMinor,
            discountedUnitPriceMinor,
            estimatedMonthlyMinor: monthlyTrips * discountedUnitPriceMinor,
          };
        });

      sendSuccess(res, {
        id: String(program._id),
        heroBadge: program.heroBadge,
        heroTitle: program.heroTitle,
        heroSubtitle: program.heroSubtitle,
        approvalPolicyTitle: program.approvalPolicyTitle,
        approvalPolicyDescription: program.approvalPolicyDescription,
        societyDiscountPercent: program.societyDiscountPercent,
        allowedCapacitiesLiters: program.allowedCapacitiesLiters,
        deliveriesPerWeekOptions: program.deliveriesPerWeekOptions,
        tankersPerDeliveryOptions: program.tankersPerDeliveryOptions,
        timeWindows: program.timeWindows,
        features: program.features,
        workflowSteps: program.workflowSteps,
        packages: enrichedPackages,
        liveRatesByCapacity,
      });
    } catch (err) {
      next(err);
    }
  }
);

export function mapSocietyPlanToDTO(doc: ISocietyPlanRequest) {
  return {
    id: String(doc._id),
    requestCode: doc.requestCode,
    customerId: String(doc.customerId),
    cityId: String(doc.cityId),
    cityName: doc.cityName,
    societyName: doc.societyName,
    registrationOrGstin: doc.registrationOrGstin,
    totalFlatsOrUnits: doc.totalFlatsOrUnits,
    fullAddress: doc.fullAddress,
    localityName: doc.localityName,
    pincode: doc.pincode,
    gateInstructions: doc.gateInstructions,
    authorisedPersonName: doc.authorisedPersonName,
    authorisedDesignation: doc.authorisedDesignation,
    authorisedPersonMobile: doc.authorisedPersonMobile,
    contactPersonName: doc.contactPersonName,
    contactPersonMobile: doc.contactPersonMobile,
    deliveriesPerWeek: doc.deliveriesPerWeek,
    capacityLiters: doc.capacityLiters,
    tankersPerDelivery: doc.tankersPerDelivery,
    preferredTimeWindow: doc.preferredTimeWindow,
    monthlyTrips: doc.monthlyTrips,
    estimatedMonthlyMinor: doc.estimatedMonthlyMinor,
    priorityTier: doc.priorityTier,
    directSupplierDispatch: doc.directSupplierDispatch,
    status: doc.status,
    adminReviewNotes: doc.adminReviewNotes,
    reviewedAt: doc.reviewedAt ? doc.reviewedAt.toISOString() : undefined,
    notes: doc.notes,
    agreementStatus: doc.agreementStatus ?? 'NONE',
    agreementTitle: doc.agreementTitle,
    agreementBody: doc.agreementBody,
    agreementUrl: doc.agreementUrl,
    agreementSentAt: doc.agreementSentAt ? doc.agreementSentAt.toISOString() : undefined,
    agreementSignedAt: doc.agreementSignedAt ? doc.agreementSignedAt.toISOString() : undefined,
    agreementSignedByName: doc.agreementSignedByName,
    assignedSupplierId: doc.assignedSupplierId ? String(doc.assignedSupplierId) : undefined,
    assignedSupplierName: doc.assignedSupplierName,
    assignedSupplierMobile: doc.assignedSupplierMobile,
    assignedAt: doc.assignedAt ? doc.assignedAt.toISOString() : undefined,
    pushedToBid: Boolean(doc.pushedToBid),
    pushedToBidAt: doc.pushedToBidAt ? doc.pushedToBidAt.toISOString() : undefined,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

const createSocietyRequestSchema = z.object({
  cityId: objectIdSchema,
  societyName: z.string().trim().min(2).max(160),
  registrationOrGstin: z.string().trim().max(40).optional(),
  totalFlatsOrUnits: z.number().int().min(1).max(20000).optional(),
  fullAddress: z.string().trim().min(5).max(300),
  localityName: z.string().trim().max(120).optional(),
  pincode: z.string().trim().max(12).optional(),
  gateInstructions: z.string().trim().max(300).optional(),
  authorisedPersonName: z.string().trim().min(2).max(100),
  authorisedDesignation: z.string().trim().max(80).optional(),
  authorisedPersonMobile: mobileSchema,
  contactPersonName: z.string().trim().min(2).max(100),
  contactPersonMobile: mobileSchema,
  deliveriesPerWeek: z.number().int().min(1).max(7),
  capacityLiters: z.number().int().min(1000),
  tankersPerDelivery: z.number().int().min(1).max(10),
  preferredTimeWindow: z.string().trim().min(2).max(80),
  estimatedMonthlyMinor: z.number().int().nonnegative(),
  notes: z.string().trim().max(500).optional(),
});

societyRouter.use(authenticate, requireRoles(USER_ROLES.CUSTOMER));

societyRouter.post(
  '/requests',
  validateBody(createSocietyRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const city = await CityModel.findOne({
        _id: req.body.cityId,
        isActive: true,
        isDeleted: false,
      }).lean();
      if (!city) throw new NotFoundError('Active city');

      const monthlyTrips = req.body.deliveriesPerWeek * 4 * req.body.tankersPerDelivery;

      const created = await SocietyPlanRequestModel.create({
        ...req.body,
        requestCode: generateCode('SOC'),
        customerId: req.actor!.userId,
        cityName: city.name,
        monthlyTrips,
        priorityTier: 'PRIORITY_SOCIETY',
        directSupplierDispatch: false,
        status: 'PENDING_APPROVAL',
      });

      sendSuccess(
        res,
        mapSocietyPlanToDTO(created),
        'Priority Society Plan request submitted for Admin approval',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

societyRouter.get(
  '/requests/me',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rows = await SocietyPlanRequestModel.find({
        customerId: req.actor!.userId,
      }).sort({ createdAt: -1 });
      sendSuccess(res, rows.map(mapSocietyPlanToDTO));
    } catch (err) {
      next(err);
    }
  }
);

societyRouter.post(
  '/requests/:id/sign-agreement',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await SocietyPlanRequestModel.findOne({
        _id: req.params.id,
        customerId: req.actor!.userId,
      });
      if (!doc) {
        res.status(404).json({ success: false, message: 'Society request not found' });
        return;
      }
      doc.agreementStatus = 'SIGNED';
      doc.agreementSignedAt = new Date();
      doc.agreementSignedByName =
        typeof req.body?.signerName === 'string' && req.body.signerName.trim()
          ? req.body.signerName.trim()
          : doc.authorisedPersonName;
      await doc.save();

      // Auto-create Contract + 30% Advance Invoice so both appear in Admin Contracts/Invoices & Customer Dashboard
      const contractNumber = `CNT-${doc.requestCode}`;
      const startDate = new Date();
      const dueDate = new Date(Date.now() + 30 * 86400 * 1000);
      const totalMinor = Math.max(0, doc.estimatedMonthlyMinor || 0);
      const advanceRequiredMinor = Math.round(totalMinor * 0.3);
      const perTankerPriceMinor = Math.round(totalMinor / Math.max(1, doc.monthlyTrips || 1));

      let contract = await B2BContractModel.findOne({ contractNumber });
      if (!contract) {
        contract = await B2BContractModel.create({
          contractNumber,
          customerId: doc.customerId,
          businessName: doc.societyName,
          waterCategory: B2B_WATER_CATEGORIES.POTABLE,
          tankerCapacityLiters: doc.capacityLiters,
          dailyTankerCount: doc.tankersPerDelivery,
          perTankerPriceMinor,
          monthlyEstimateMinor: totalMinor,
          startDate,
          endDate: dueDate,
          status: B2B_CONTRACT_STATUSES.ACTIVE,
          deliveriesCompleted: 0,
          advancePercent: 30,
          advanceRequiredMinor,
          advancePaidMinor: 0,
          detailsUnlocked: false,
          agreementPdfUrl: doc.agreementUrl,
          agreementPdfName: doc.agreementTitle,
          deliveryTimeWindow: doc.preferredTimeWindow,
          notes: `Monthly Tankers: ${doc.monthlyTrips} | Agreement Signed`,
        });
      }

      const invoiceNumber = `INV-${doc.requestCode}`;
      let invoice = await B2BInvoiceModel.findOne({ invoiceNumber });
      if (!invoice) {
        invoice = await B2BInvoiceModel.create({
          invoiceNumber,
          contractId: contract._id,
          customerId: doc.customerId,
          businessName: doc.societyName,
          billingPeriodLabel: `${startDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} (30 Days)`,
          totalDeliveries: doc.monthlyTrips,
          subtotalMinor: totalMinor,
          taxMinor: 0,
          totalAmountMinor: totalMinor,
          status: 'PENDING',
          dueDate,
        });
      }

      sendSuccess(
        res,
        {
          ...mapSocietyPlanToDTO(doc),
          contractId: String(contract._id),
          invoiceId: String(invoice._id),
          advanceRequiredMinor,
        },
        'Agreement signed! Please pay 30% advance to unlock supplier assignment.'
      );
    } catch (err) {
      next(err);
    }
  }
);
