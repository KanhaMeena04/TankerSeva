import mongoose, { Schema, type Document } from 'mongoose';
import {
  SUPPORT_TICKET_STATUSES,
  USER_ROLES,
  type SupportTicketStatus,
  type UserRole,
} from '@tankerseva/shared-constants';

export interface ISupportMessage {
  senderRole: UserRole;
  senderName: string;
  text: string;
  createdAt: Date;
}

export interface ISupportTicket extends Document {
  ticketCode: string;
  userId: mongoose.Types.ObjectId;
  role: UserRole;
  bookingId?: mongoose.Types.ObjectId;
  cityId?: mongoose.Types.ObjectId;
  category: string;
  subject: string;
  description: string;
  messages: ISupportMessage[];
  status: SupportTicketStatus;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  assignedToUserId?: mongoose.Types.ObjectId;
  resolutionNotes?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const supportTicketSchema = new Schema<ISupportTicket>(
  {
    ticketCode: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: Object.values(USER_ROLES), required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
    cityId: { type: Schema.Types.ObjectId, ref: 'City' },
    category: { type: String, required: true },
    subject: { type: String, required: true },
    description: { type: String, required: true },
    messages: [
      {
        senderRole: { type: String, enum: Object.values(USER_ROLES), required: true },
        senderName: { type: String, required: true },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    status: {
      type: String,
      enum: Object.values(SUPPORT_TICKET_STATUSES),
      default: SUPPORT_TICKET_STATUSES.OPEN,
      index: true,
    },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], default: 'MEDIUM' },
    assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    resolutionNotes: { type: String },
    resolvedAt: { type: Date },
  },
  { timestamps: true, collection: 'support_tickets' }
);

export const SupportTicketModel = mongoose.model<ISupportTicket>(
  'SupportTicket',
  supportTicketSchema
);
