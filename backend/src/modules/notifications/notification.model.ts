import mongoose, { Schema, type Document } from 'mongoose';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENTS,
  type NotificationChannel,
  type NotificationEvent,
} from '@tankerseva/shared-constants';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  event: NotificationEvent;
  channel: NotificationChannel;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  isRead: boolean;
  readAt?: Date;
  deliveryStatus: 'QUEUED' | 'SENT' | 'FAILED';
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: String, enum: Object.values(NOTIFICATION_EVENTS), required: true },
    channel: {
      type: String,
      enum: Object.values(NOTIFICATION_CHANNELS),
      default: NOTIFICATION_CHANNELS.IN_APP,
    },
    title: { type: String, required: true },
    body: { type: String, required: true },
    data: { type: Schema.Types.Mixed },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
    deliveryStatus: { type: String, enum: ['QUEUED', 'SENT', 'FAILED'], default: 'SENT' },
  },
  { timestamps: true, collection: 'notifications' }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

export const NotificationModel = mongoose.model<INotification>('Notification', notificationSchema);
