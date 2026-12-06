import mongoose, { Schema, type Document } from 'mongoose';

export interface IOtpSession extends Document {
  mobile: string;
  role: string;
  purpose: 'LOGIN' | 'REGISTER' | 'PASSWORD_RESET';
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
}

const otpSessionSchema = new Schema<IOtpSession>(
  {
    mobile: { type: String, required: true, index: true },
    role: { type: String, required: true },
    purpose: { type: String, enum: ['LOGIN', 'REGISTER', 'PASSWORD_RESET'], default: 'LOGIN' },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date },
  },
  { timestamps: true, collection: 'otp_sessions' }
);

otpSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpSessionModel = mongoose.model<IOtpSession>('OtpSession', otpSessionSchema);
