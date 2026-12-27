import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@tankerseva/shared-constants';
import {
  changePasswordSchema,
  passwordLoginSchema,
  pinLoginSchema,
  refreshTokenSchema,
  requestOtpSchema,
  supplierPinRegisterSchema,
  verifyOtpSchema,
} from '@tankerseva/shared-schemas';
import { authenticate, type AuthenticatedRequest } from '../../middlewares/auth.js';
import { authRateLimiter } from '../../middlewares/rateLimiter.js';
import { validateBody } from '../../middlewares/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { NotFoundError } from '../../utils/errors.js';
import { UserModel } from '../users/user.model.js';
import {
  changeUserPassword,
  changeUserPin,
  checkMobileRegistered,
  loginWithPassword,
  loginWithPin,
  mapUserToDTO,
  registerSupplierWithPin,
  requestOtp,
  resetPinWithOtp,
  revokeSession,
  rotateRefreshToken,
  verifyOtpAndAuthenticate,
} from './auth.service.js';

export const authRouter = Router();

authRouter.post(
  '/request-otp',
  authRateLimiter,
  validateBody(requestOtpSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await requestOtp(req.body);
      sendSuccess(res, result, 'OTP sent successfully');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/verify-otp',
  authRateLimiter,
  validateBody(verifyOtpSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await verifyOtpAndAuthenticate(req.body);
      sendSuccess(res, result, 'Authenticated successfully');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  authRateLimiter,
  validateBody(passwordLoginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await loginWithPassword(req.body);
      sendSuccess(res, result, 'Logged in successfully');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/pin-login',
  authRateLimiter,
  validateBody(pinLoginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await loginWithPin(req.body);
      sendSuccess(res, result, 'Logged in with PIN');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/supplier-register',
  authRateLimiter,
  validateBody(supplierPinRegisterSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await registerSupplierWithPin(req.body);
      sendSuccess(res, result, 'Supplier account created', 201);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/refresh',
  validateBody(refreshTokenSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken);
      sendSuccess(res, tokens, 'Token refreshed');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/logout',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await revokeSession(req.actor!.userId, req.body?.refreshToken);
      sendSuccess(res, { loggedOut: true }, 'Logged out');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get(
  '/me',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await UserModel.findById(req.actor!.userId);
      if (!user) throw new NotFoundError('User');
      sendSuccess(res, { user: mapUserToDTO(user) });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await changeUserPassword({
        userId: req.actor!.userId,
        currentPassword: req.body.currentPassword,
        newPassword: req.body.newPassword,
      });
      sendSuccess(res, { updated: true }, 'Password updated');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/change-pin',
  authenticate,
  validateBody(
    z.object({
      currentPin: z.string().trim().regex(/^\d{4}$/).optional(),
      newPin: z.string().trim().regex(/^\d{4}$/, 'New PIN must be 4 digits'),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await changeUserPin({
        userId: req.actor!.userId,
        currentPin: req.body.currentPin,
        newPin: req.body.newPin,
      });
      sendSuccess(res, { updated: true }, '4-digit PIN updated');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/reset-pin-otp',
  authRateLimiter,
  validateBody(
    z.object({
      mobile: z.string().trim().min(10).max(20),
      otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
      role: z.enum([USER_ROLES.SUPPLIER_OWNER, USER_ROLES.DRIVER, USER_ROLES.CUSTOMER]),
      newPin: z.string().trim().regex(/^\d{4}$/, 'New PIN must be 4 digits'),
    })
  ),
  async (req, res, next) => {
    try {
      const result = await resetPinWithOtp(req.body);
      sendSuccess(res, result, '4-digit PIN reset successfully');
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/check-mobile',
  authRateLimiter,
  validateBody(
    z.object({
      mobile: z.string().trim().min(10).max(20),
      role: z.enum([USER_ROLES.SUPPLIER_OWNER, USER_ROLES.DRIVER, USER_ROLES.CUSTOMER]),
    })
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await checkMobileRegistered(req.body);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);
