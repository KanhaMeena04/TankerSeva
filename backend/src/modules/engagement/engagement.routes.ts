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
import { SupportChatModel } from '../support/supportChat.model.js';
import { SupportTicketModel } from '../support/supportTicket.model.js';
import { CustomerProfileModel } from '../customers/customerProfile.model.js';
import { SystemSettingModel } from '../admin/systemSetting.model.js';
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

engagementRouter.post(
  '/notifications/push-token',
  authenticate,
  validateBody(z.object({ token: z.string().trim().min(10).max(300) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await UserModel.updateOne(
        { _id: req.actor!.userId },
        { $addToSet: { fcmTokens: req.body.token } }
      );
      sendSuccess(res, { registered: true }, 'Push token registered');
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.patch(
  '/notifications/read-all',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await NotificationModel.updateMany(
        { userId: req.actor!.userId, isRead: { $ne: true } },
        { $set: { isRead: true, readAt: new Date() } }
      );
      sendSuccess(res, { ok: true }, 'All notifications marked as read');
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

engagementRouter.delete(
  '/notifications/:id',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const deleted = await NotificationModel.findOneAndDelete({
        _id: req.params.id,
        userId: req.actor!.userId,
      });
      if (!deleted) throw new NotFoundError('Notification');
      sendSuccess(res, { deleted: true, id: String(deleted._id) }, 'Notification deleted');
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.post(
  '/notifications/bulk-delete',
  authenticate,
  validateBody(
    z.object({
      ids: z.array(z.string().min(1)).optional(),
      deleteAll: z.boolean().optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = { userId: req.actor!.userId };
      if (!req.body.deleteAll) {
        const ids = req.body.ids ?? [];
        if (ids.length === 0) {
          sendSuccess(res, { deletedCount: 0 });
          return;
        }
        filter._id = { $in: ids };
      }
      const result = await NotificationModel.deleteMany(filter);
      sendSuccess(res, { deletedCount: result.deletedCount ?? 0 }, 'Notifications deleted');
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

const DEFAULT_SUPPORT_FAQS = [
  {
    id: 'faq-delivery-time',
    question: 'How long does instant tanker delivery take?',
    answer: 'Instant water tanker deliveries typically arrive within 30 to 60 minutes depending on your city zone and traffic.',
  },
  {
    id: 'faq-gate-pin',
    question: 'Where do I find my Delivery Gate PIN?',
    answer: 'Your 4-digit Permanent Delivery Gate PIN is shown on your Profile card and on the active tracking screen.',
  },
  {
    id: 'faq-wallet',
    question: 'How do I use my Refer & Earn wallet balance?',
    answer: 'Your wallet balance can be applied directly on the Confirm Details screen before placing a booking (non-withdrawable).',
  },
];

async function getDynamicSupportFaqs() {
  const doc = await SystemSettingModel.findOne({ key: 'supportFaqs' }).lean();
  if (Array.isArray(doc?.value) && doc.value.length > 0) {
    return doc.value as Array<{ id: string; question: string; answer: string }>;
  }
  return DEFAULT_SUPPORT_FAQS;
}

// Dynamic FAQ Q&A
engagementRouter.get('/support/faqs', authenticate, async (_req, res, next) => {
  try {
    const faqs = await getDynamicSupportFaqs();
    sendSuccess(res, faqs);
  } catch (err) {
    next(err);
  }
});

engagementRouter.put(
  '/support/faqs',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUPPORT_WRITE),
  validateBody(
    z.object({
      faqs: z.array(
        z.object({
          id: z.string().trim().min(1),
          question: z.string().trim().min(3).max(200),
          answer: z.string().trim().min(3).max(1000),
        })
      ),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await SystemSettingModel.findOneAndUpdate(
        { key: 'supportFaqs' },
        { $set: { value: req.body.faqs, updatedByUserId: req.actor!.userId } },
        { upsert: true }
      );
      sendSuccess(res, req.body.faqs, 'Support FAQs updated');
    } catch (err) {
      next(err);
    }
  }
);

// Direct Real-Time Customer <-> Admin Support Chat
engagementRouter.get(
  '/support/chat/me',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const [user, profile, faqs] = await Promise.all([
        UserModel.findById(req.actor!.userId).select('name mobile').lean(),
        CustomerProfileModel.findOne({ userId: req.actor!.userId }).select('customerCode').lean(),
        getDynamicSupportFaqs(),
      ]);

      let thread: Record<string, unknown> | null = await SupportChatModel.findOne({
        userId: req.actor!.userId,
      }).lean();
      if (!thread) {
        const created = await SupportChatModel.create({
          userId: req.actor!.userId,
          customerCode: profile?.customerCode ?? '',
          userName: user?.name ?? 'Customer',
          userMobile: user?.mobile ?? '',
          messages: [],
          lastMessageAt: new Date(),
          unreadByAdminCount: 0,
        });
        thread = created.toObject() as unknown as Record<string, unknown>;
      }

      sendSuccess(res, {
        thread: { ...thread, id: String(thread._id), userId: String(thread.userId) },
        faqs,
      });
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.post(
  '/support/chat/me/message',
  authenticate,
  validateBody(
    z.object({
      text: z.string().trim().min(1).max(2000),
      faqId: z.string().trim().optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const [user, profile, faqs] = await Promise.all([
        UserModel.findById(req.actor!.userId).select('name mobile').lean(),
        CustomerProfileModel.findOne({ userId: req.actor!.userId }).select('customerCode').lean(),
        getDynamicSupportFaqs(),
      ]);

      const userMsg = {
        senderRole: req.actor!.role,
        senderName: user?.name ?? 'Customer',
        text: req.body.text,
        createdAt: new Date(),
      };

      const matchedFaq = req.body.faqId
        ? faqs.find((f) => f.id === req.body.faqId)
        : undefined;
      const botMsg = matchedFaq
        ? {
            senderRole: 'BOT' as const,
            senderName: 'TankerSeva Support',
            text: matchedFaq.answer,
            createdAt: new Date(),
          }
        : null;

      const pushMsgs = botMsg ? [userMsg, botMsg] : [userMsg];
      const lastText = botMsg ? botMsg.text : userMsg.text;

      const updated = await SupportChatModel.findOneAndUpdate(
        { userId: req.actor!.userId },
        {
          $setOnInsert: { userId: req.actor!.userId },
          $set: {
            customerCode: profile?.customerCode ?? '',
            userName: user?.name ?? 'Customer',
            userMobile: user?.mobile ?? '',
            lastMessageText: lastText,
            lastMessageAt: new Date(),
          },
          $push: { messages: { $each: pushMsgs } },
          $inc: { unreadByAdminCount: botMsg ? 0 : 1 },
        },
        { upsert: true, new: true }
      );

      const payload = {
        userId: req.actor!.userId,
        customerCode: updated.customerCode ?? '',
        userName: updated.userName,
        userMobile: updated.userMobile,
        messages: pushMsgs,
        thread: { ...updated.toObject(), id: String(updated._id), userId: String(updated.userId) },
      };

      emitToUser(req.actor!.userId, 'support:chat_message', payload);
      emitToAdminSupport('support:chat_message', payload);

      sendSuccess(res, payload.thread, 'Message sent', 201);
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.get(
  '/support/chats',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUPPORT_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const threads = await SupportChatModel.find().sort({ lastMessageAt: -1 }).lean();
      sendSuccess(
        res,
        threads.map((t) => ({ ...t, id: String(t._id), userId: String(t.userId) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

engagementRouter.post(
  '/support/chats/:userId/reply',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUPPORT_WRITE),
  validateBody(z.object({ text: z.string().trim().min(1).max(2000) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const adminUser = await UserModel.findById(req.actor!.userId).select('name').lean();
      const adminMsg = {
        senderRole: req.actor!.role,
        senderName: adminUser?.name || 'TankerSeva Support',
        text: req.body.text,
        createdAt: new Date(),
      };

      const updated = await SupportChatModel.findOneAndUpdate(
        { userId: req.params.userId },
        {
          $push: { messages: adminMsg },
          $set: {
            lastMessageText: adminMsg.text,
            lastMessageAt: new Date(),
            unreadByAdminCount: 0,
          },
        },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Support chat');

      const payload = {
        userId: String(updated.userId),
        customerCode: updated.customerCode ?? '',
        userName: updated.userName,
        userMobile: updated.userMobile,
        messages: [adminMsg],
        thread: { ...updated.toObject(), id: String(updated._id), userId: String(updated.userId) },
      };

      emitToUser(String(updated.userId), 'support:chat_message', payload);
      emitToAdminSupport('support:chat_message', payload);

      sendSuccess(res, payload.thread, 'Reply sent', 201);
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
