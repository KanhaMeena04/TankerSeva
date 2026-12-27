import mongoose, { Schema, type Document } from 'mongoose';
import { USER_ROLES, type UserRole } from '@tankerseva/shared-constants';

export interface ISupportChatMessage {
  senderRole: UserRole | 'BOT';
  senderName: string;
  text: string;
  createdAt: Date;
}

export interface ISupportChat extends Document {
  userId: mongoose.Types.ObjectId;
  customerCode?: string;
  userName: string;
  userMobile: string;
  messages: ISupportChatMessage[];
  lastMessageText?: string;
  lastMessageAt: Date;
  unreadByAdminCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const supportChatSchema = new Schema<ISupportChat>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    customerCode: { type: String, trim: true },
    userName: { type: String, required: true, trim: true },
    userMobile: { type: String, required: true, trim: true },
    messages: [
      {
        senderRole: {
          type: String,
          enum: [...Object.values(USER_ROLES), 'BOT'],
          required: true,
        },
        senderName: { type: String, required: true },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    lastMessageText: { type: String },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    unreadByAdminCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, collection: 'support_chats' }
);

export const SupportChatModel = mongoose.model<ISupportChat>('SupportChat', supportChatSchema);
