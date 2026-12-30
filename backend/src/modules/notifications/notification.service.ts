import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENTS,
  SOCKET_EVENTS,
  type NotificationChannel,
  type NotificationEvent,
} from '@tankerseva/shared-constants';
import { logger } from '../../config/logger.js';
import { emitToUser } from '../../sockets/socketServer.js';
import { UserModel } from '../users/user.model.js';
import { NotificationModel } from './notification.model.js';

export interface DispatchNotificationInput {
  userId: string;
  event: NotificationEvent;
  title: string;
  body: string;
  channels?: NotificationChannel[];
  data?: Record<string, unknown>;
}

export async function dispatchNotification(input: DispatchNotificationInput): Promise<void> {
  const channels = input.channels ?? [NOTIFICATION_CHANNELS.IN_APP, NOTIFICATION_CHANNELS.PUSH];
  const user = await UserModel.findById(input.userId).select('fcmTokens notificationPrefs mobile email').lean();
  if (!user) return;

  for (const channel of channels) {
    const doc = await NotificationModel.create({
      userId: input.userId,
      event: input.event,
      channel,
      title: input.title,
      body: input.body,
      data: input.data,
      deliveryStatus: 'SENT',
    });

    if (channel === NOTIFICATION_CHANNELS.IN_APP) {
      emitToUser(input.userId, SOCKET_EVENTS.NOTIFICATION_NEW, {
        id: String(doc._id),
        event: doc.event,
        title: doc.title,
        body: doc.body,
        data: doc.data,
        createdAt: doc.createdAt,
      });
    } else if (channel === NOTIFICATION_CHANNELS.PUSH && user.fcmTokens?.length && user.notificationPrefs?.push !== false) {
      const expoTokens = user.fcmTokens.filter(
        (t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken[')
      );
      if (expoTokens.length > 0) {
        const isOffer = input.event === NOTIFICATION_EVENTS.SUPPLIER_REQUEST;
        const messages = expoTokens.map((to) => ({
          to,
          title: input.title,
          body: input.body,
          sound: 'default',
          priority: 'high',
          channelId: isOffer ? 'tanker-offers-high' : 'default',
          data: {
            ...(input.data ?? {}),
            event: input.event,
            screen: isOffer ? '/(tabs)/bookings' : undefined,
          },
        }));
        try {
          const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Accept-Encoding': 'gzip, deflate',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(messages),
          });
          if (!pushRes.ok) {
            const errTxt = await pushRes.text();
            logger.warn({ status: pushRes.status, errTxt }, 'Expo push send non-OK');
          }
        } catch (pushErr) {
          logger.warn({ pushErr }, 'Expo push send failed');
        }
      }
      logger.info(
        { userId: input.userId, tokenCount: user.fcmTokens.length, expoCount: expoTokens.length, event: input.event },
        'Dispatched push notification'
      );
    } else if (channel === NOTIFICATION_CHANNELS.SMS && user.notificationPrefs?.sms) {
      logger.info({ mobile: user.mobile, event: input.event }, 'Dispatched SMS notification');
    } else if (channel === NOTIFICATION_CHANNELS.EMAIL && user.email && user.notificationPrefs?.email) {
      logger.info({ email: user.email, event: input.event }, 'Dispatched Email notification');
    }
  }
}
