import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { PERMISSIONS, SUPPORT_TICKET_STATUSES, USER_ROLES } from '@tankerseva/shared-constants';
import { createReviewSchema } from '@tankerseva/shared-schemas';
import {
  authenticate,
  requireAdminPermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { generateCode } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { CmsContentModel } from '../cms/cmsContent.model.js';
import { CouponModel } from '../coupons/coupon.model.js';
import { NotificationModel } from '../notifications/notification.model.js';
import { ReviewModel } from '../reviews/review.model.js';
import { SupportTicketModel } from '../support/supportTicket.model.js';
import { UserModel } from '../users/user.model.js';
import { emitToAdminSupport, emitToUser } from '../../sockets/socketServer.js';

export const engagementRouter = Router();

// Notifications
engagementRouter.get(
  '/notifications',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rows = await NotificationModel.find({ userId: req.actor!.userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      sendSuccess(
        res,
        rows.map((n) => ({ ...n, id: String(n._id), userId: String(n.userId) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.patch(
  '/notifications/:id/read',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await NotificationModel.findOneAndUpdate(
        { _id: req.params.id, userId: req.actor!.userId },
        { $set: { isRead: true, readAt: new Date() } },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Notification');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) });
    } catch (err) {
      next(err);
    }
  }
);

// Reviews
engagementRouter.post(
  '/reviews',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(createReviewSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await BookingItemModel.findOne({
        _id: req.body.bookingItemId,
        bookingId: req.body.bookingId,
        customerId: req.actor!.userId,
      }).lean();
      if (!item || !item.assignedSupplierId) {
        throw new NotFoundError('Delivered booking item');
      }
      const review = await ReviewModel.create({
        bookingId: req.body.bookingId,
        bookingItemId: req.body.bookingItemId,
        customerId: req.actor!.userId,
        supplierId: item.assignedSupplierId,
        rating: req.body.rating,
        comment: req.body.comment,
      });
      sendSuccess(res, { ...review.toObject(), id: String(review._id) }, 'Review submitted', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Support Tickets
engagementRouter.post(
  '/support/tickets',
  authenticate,
  validateBody(
    z.object({
      bookingId: z.string().optional(),
      category: z.string().min(2).max(60),
      subject: z.string().min(3).max(160),
      description: z.string().min(5).max(2000),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await UserModel.findById(req.actor!.userId).select('name').lean();
      const ticket = await SupportTicketModel.create({
        ticketCode: generateCode('TKT'),
        userId: req.actor!.userId,
        role: req.actor!.role,
        bookingId: req.body.bookingId,
        category: req.body.category,
        subject: req.body.subject,
        description: req.body.description,
        priority: req.body.priority,
        messages: [
          {
            senderRole: req.actor!.role,
            senderName: user?.name || 'Customer',
            text: req.body.description,
            createdAt: new Date(),
          },
        ],
      });
      const payload = { ...ticket.toObject(), id: String(ticket._id) };
      emitToAdminSupport('support:ticket_created', payload);
      sendSuccess(res, payload, 'Support ticket created', 201);
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.get(
  '/support/tickets/me',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const tickets = await SupportTicketModel.find({ userId: req.actor!.userId })
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(
        res,
        tickets.map((t) => ({ ...t, id: String(t._id) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.get(
  '/support/tickets',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUPPORT_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const tickets = await SupportTicketModel.find().sort({ createdAt: -1 }).lean();
      sendSuccess(
        res,
        tickets.map((t) => ({ ...t, id: String(t._id) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.patch(
  '/support/tickets/:id',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUPPORT_WRITE),
  validateBody(
    z.object({
      status: z.enum(Object.values(SUPPORT_TICKET_STATUSES) as [string, ...string[]]),
      resolutionNotes: z.string().min(2).max(1000).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await SupportTicketModel.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            status: req.body.status,
            resolutionNotes: req.body.resolutionNotes,
            assignedToUserId: req.actor!.userId,
            ...(req.body.status === SUPPORT_TICKET_STATUSES.RESOLVED ? { resolvedAt: new Date() } : {}),
          },
        },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Support ticket');
      const payload = { ...updated.toObject(), id: String(updated._id) };
      emitToUser(String(updated.userId), 'support:ticket_updated', payload);
      emitToAdminSupport('support:ticket_updated', payload);
      sendSuccess(res, payload, 'Ticket updated');
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.post(
  '/support/tickets/:id/messages',
  authenticate,
  validateBody(z.object({ text: z.string().trim().min(1).max(2000) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const ticket = await SupportTicketModel.findById(req.params.id);
      if (!ticket) throw new NotFoundError('Support ticket');

      const isAdmin = req.actor!.role !== 'CUSTOMER' && req.actor!.role !== 'SUPPLIER_OWNER' && req.actor!.role !== 'DRIVER';
      if (!isAdmin && String(ticket.userId) !== req.actor!.userId) {
        throw new NotFoundError('Support ticket');
      }

      const sender = await UserModel.findById(req.actor!.userId).select('name').lean();
      const msg = {
        senderRole: req.actor!.role,
        senderName: sender?.name || (isAdmin ? 'Support Team' : 'Customer'),
        text: req.body.text,
        createdAt: new Date(),
      };

      ticket.messages.push(msg);
      if (isAdmin && ticket.status === SUPPORT_TICKET_STATUSES.OPEN) {
        ticket.status = SUPPORT_TICKET_STATUSES.IN_PROGRESS;
      }
      if (isAdmin) {
        ticket.resolutionNotes = req.body.text;
      }
      await ticket.save();

      const eventPayload = {
        ticketId: String(ticket._id),
        ticketCode: ticket.ticketCode,
        status: ticket.status,
        message: msg,
      };
      emitToUser(String(ticket.userId), 'support:message', eventPayload);
      emitToAdminSupport('support:message', eventPayload);

      sendSuccess(res, { ...ticket.toObject(), id: String(ticket._id) }, 'Message sent', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Public Coupons & CMS
engagementRouter.get('/coupons', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const now = new Date();
    const coupons = await CouponModel.find({
      isActive: true,
      validFrom: { $lte: now },
      validUntil: { $gte: now },
    }).lean();
    sendSuccess(
      res,
      coupons.map((c) => ({ ...c, id: String(c._id) }))
    );
  } catch (err) {
    next(err);
  }
});

engagementRouter.get('/cms', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = { isActive: true };
    if (typeof req.query.type === 'string' && req.query.type) {
      filter.type = req.query.type;
    }
    const items = await CmsContentModel.find(filter).sort({ sortOrder: 1 }).lean();
    sendSuccess(
      res,
      items.map((c) => ({ ...c, id: String(c._id) }))
    );
  } catch (err) {
    next(err);
  }
});
