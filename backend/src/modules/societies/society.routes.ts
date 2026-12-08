import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@tankerseva/shared-constants';
import { mobileSchema, objectIdSchema } from '@tankerseva/shared-schemas';
import { authenticate, requireRoles, type AuthenticatedRequest } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { generateCode } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { CityModel } from '../cities/city.model.js';
import { SocietyPlanRequestModel, type ISocietyPlanRequest } from './societyPlanRequest.model.js';

export const societyRouter = Router();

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
