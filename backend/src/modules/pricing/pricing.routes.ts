import { Router, type NextFunction, type Request, type Response } from 'express';
import { PERMISSIONS } from '@tankerseva/shared-constants';
import { createPricingRuleSchema, priceQuoteRequestSchema } from '@tankerseva/shared-schemas';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  authenticate,
  requireAdminPermissions,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { calculateBookingQuote, getPublicTankerCatalog } from './pricing.service.js';
import { PricingRuleModel } from './pricingRule.model.js';
import { CommercialPolicyModel } from './commercialPolicy.model.js';
import { commercialPolicyUpdateSchema } from '@tankerseva/shared-schemas';

export const pricingRouter = Router();

pricingRouter.get(
  '/catalog',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const catalog = await getPublicTankerCatalog({
        cityId: typeof req.query.cityId === 'string' && req.query.cityId ? req.query.cityId : undefined,
        zoneId: typeof req.query.zoneId === 'string' && req.query.zoneId ? req.query.zoneId : undefined,
      });
      sendSuccess(res, catalog, 'Tanker pricing catalog fetched');
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.get(
  '/commercial-policy',
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const policy =
        (await CommercialPolicyModel.findOne({ key: 'GLOBAL' }).lean()) ??
        (await CommercialPolicyModel.create({ key: 'GLOBAL' })).toObject();
      sendSuccess(res, policy);
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.put(
  '/commercial-policy',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PRICING_WRITE),
  validateBody(commercialPolicyUpdateSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const policy = await CommercialPolicyModel.findOneAndUpdate(
        { key: 'GLOBAL' },
        { $set: { ...req.body, updatedBy: req.actor!.userId } },
        { new: true, upsert: true }
      );
      await recordAuditLog({
        actor: req.actor,
        action: 'UPDATE_COMMERCIAL_POLICY',
        resourceType: 'CommercialPolicy',
        resourceId: String(policy._id),
        afterState: req.body,
      });
      sendSuccess(res, policy, 'Commercial policy updated');
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.post(
  '/quote',
  validateBody(priceQuoteRequestSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const quote = await calculateBookingQuote({
        cityId: req.body.cityId,
        zoneId: req.body.zoneId,
        bookingType: req.body.bookingType,
        items: req.body.items,
        deliveryCoordinates: req.body.deliveryLocation.coordinates,
        couponCode: req.body.couponCode,
        isUrgent: req.body.isUrgent,
      });
      sendSuccess(res, quote, 'Price quote calculated');
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.get(
  '/rules',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PRICING_READ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = {};
      if (typeof req.query.cityId === 'string' && req.query.cityId) {
        filter.cityId = req.query.cityId;
      }
      const rules = await PricingRuleModel.find(filter).sort({ createdAt: -1 }).lean();
      sendSuccess(
        res,
        rules.map((r) => ({
          ...r,
          id: String(r._id),
          cityId: String(r.cityId),
          zoneId: r.zoneId ? String(r.zoneId) : undefined,
        }))
      );
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.post(
  '/rules',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PRICING_WRITE),
  validateBody(createPricingRuleSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rule = await PricingRuleModel.create({
        ...req.body,
        effectiveFrom: new Date(req.body.effectiveFrom),
        effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : undefined,
      });
      await recordAuditLog({
        actor: req.actor,
        action: 'CREATE_PRICING_RULE',
        resourceType: 'PricingRule',
        resourceId: String(rule._id),
        cityId: req.body.cityId,
        afterState: req.body,
      });
      sendSuccess(res, { ...rule.toObject(), id: String(rule._id) }, 'Pricing rule created', 201);
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.patch(
  '/rules/:ruleId',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PRICING_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await PricingRuleModel.findByIdAndUpdate(
        String(req.params.ruleId),
        { $set: req.body },
        { new: true }
      );
      if (!updated) {
        res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Pricing rule not found' } });
        return;
      }
      await recordAuditLog({
        actor: req.actor,
        action: 'UPDATE_PRICING_RULE',
        resourceType: 'PricingRule',
        resourceId: String(updated._id),
        cityId: String(updated.cityId),
        afterState: req.body,
      });
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'Pricing rule updated');
    } catch (err) {
      next(err);
    }
  }
);

pricingRouter.delete(
  '/rules/:ruleId',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PRICING_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const deleted = await PricingRuleModel.findByIdAndDelete(String(req.params.ruleId));
      if (!deleted) {
        res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Pricing rule not found' } });
        return;
      }
      await recordAuditLog({
        actor: req.actor,
        action: 'DELETE_PRICING_RULE',
        resourceType: 'PricingRule',
        resourceId: String(deleted._id),
        cityId: String(deleted.cityId),
      });
      sendSuccess(res, { deleted: true }, 'Pricing rule deleted');
    } catch (err) {
      next(err);
    }
  }
);
