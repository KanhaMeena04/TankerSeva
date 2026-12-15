import { Router, type NextFunction, type Response } from 'express';
import { USER_ROLES } from '@tankerseva/shared-constants';
import { businessProfileUpdateSchema, businessSiteSchema } from '@tankerseva/shared-schemas';
import { authenticate, requireRoles, type AuthenticatedRequest } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { CustomerProfileModel } from './customerProfile.model.js';

export const customerBusinessRouter = Router();

customerBusinessRouter.patch(
  '/business-profile',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(businessProfileUpdateSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await CustomerProfileModel.findOneAndUpdate(
        { userId: req.actor!.userId },
        {
          $set: {
            accountType: req.body.accountType,
            businessProfile: {
              businessName: req.body.businessName,
              businessCategory: req.body.businessCategory,
              contactPerson: req.body.contactPerson,
              email: req.body.email,
              gstin: req.body.gstin,
              businessAddress: req.body.businessAddress,
              billingDetails: req.body.billingDetails,
            },
          },
        },
        { new: true, upsert: true }
      );
      sendSuccess(res, { ...profile.toObject(), id: String(profile._id) }, 'Business profile updated');
    } catch (err) {
      next(err);
    }
  }
);

customerBusinessRouter.get(
  '/business-sites',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await CustomerProfileModel.findOne({ userId: req.actor!.userId }).lean();
      sendSuccess(
        res,
        (profile?.businessSites ?? []).map((s) => ({ ...s, id: String(s._id), cityId: String(s.cityId) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

customerBusinessRouter.post(
  '/business-sites',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(businessSiteSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await CustomerProfileModel.findOne({ userId: req.actor!.userId });
      if (!profile) throw new NotFoundError('CustomerProfile');

      if (req.body.isDefault) {
        profile.businessSites.forEach((s) => {
          s.isDefault = false;
        });
      }
      profile.businessSites.push(req.body);
      await profile.save();
      const added = profile.businessSites[profile.businessSites.length - 1];
      sendSuccess(res, { ...added, id: String(added._id) }, 'Business site added', 201);
    } catch (err) {
      next(err);
    }
  }
);

customerBusinessRouter.delete(
  '/business-sites/:siteId',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await CustomerProfileModel.findOneAndUpdate(
        { userId: req.actor!.userId },
        { $pull: { businessSites: { _id: req.params.siteId } } },
        { new: true }
      );
      if (!profile) throw new NotFoundError('CustomerProfile');
      sendSuccess(res, { deleted: true }, 'Business site removed');
    } catch (err) {
      next(err);
    }
  }
);
