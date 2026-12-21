import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  API_VERSION: z.string().default('v1'),
  APP_NAME: z.string().default('TankerSeva'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://localhost:3001,http://localhost:5173,http://localhost:5174'),
  TRUST_PROXY: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  LOG_LEVEL: z.string().default('info'),

  MONGODB_URI: z.string().default('mongodb://localhost:27017/tankerseva'),
  MONGODB_DB_NAME: z.string().default('tankerseva'),
  MONGODB_MAX_POOL_SIZE: z.coerce.number().int().positive().default(50),

  REDIS_URL: z.string().optional(),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),

  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_minimum_32_characters_long'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_minimum_32_characters_long'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  OTP_HMAC_SECRET: z.string().min(16).default('dev_otp_hmac_secret_minimum_32_characters'),
  DATA_ENCRYPTION_KEY: z
    .string()
    .length(64)
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  OTP_EXPIRY_SECONDS: z.coerce.number().int().positive().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  PLAY_REVIEW_ACCESS_ENABLED: z.string().default('false').transform((v) => v === 'true'),
  TWOFACTOR_API_KEY: z.string().optional(),
  TWO_FACTOR_TEMPLATE_NAME: z.string().optional(),
  DELIVERY_OTP_EXPIRY_SECONDS: z.coerce.number().int().positive().default(7200),
  DELIVERY_OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(20),

  DEFAULT_CURRENCY: z.string().default('INR'),
  DEFAULT_INSTANT_ADVANCE_PERCENT: z.coerce.number().min(0).max(100).default(20),
  DEFAULT_SCHEDULED_ADVANCE_PERCENT: z.coerce.number().min(0).max(100).default(50),
  DEFAULT_PLATFORM_FEE_PERCENT: z.coerce.number().min(0).max(50).default(5),
  DEFAULT_SUPPLIER_COMMISSION_PERCENT: z.coerce.number().min(0).max(50).default(10),
  DEFAULT_SUPPLIER_RESPONSE_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(120),
  DEFAULT_SCHEDULED_VISIBILITY_MINUTES: z.coerce.number().int().positive().default(120),
  DEFAULT_TAX_PERCENT: z.coerce.number().min(0).max(50).default(18),

  PAYMENT_GATEWAY_PROVIDER: z.enum(['razorpay', 'cashfree']).default('cashfree'),
  RAZORPAY_KEY_ID: z.string().default('rzp_test_placeholder'),
  RAZORPAY_KEY_SECRET: z.string().default('rzp_test_secret_placeholder'),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('rzp_webhook_secret_placeholder'),

  CASHFREE_ENV: z.enum(['sandbox', 'production']).default('production'),
  CASHFREE_APP_ID: z.string().optional(),
  CASHFREE_SECRET_KEY: z.string().optional(),
  CASHFREE_WEBHOOK_SECRET: z.string().optional(),
  CASHFREE_PAYOUT_CLIENT_ID: z.string().optional(),
  CASHFREE_PAYOUT_CLIENT_SECRET: z.string().optional(),
  PUBLIC_WEB_URL: z.string().default('http://localhost:3000'),

  STORAGE_PROVIDER: z.enum(['local', 's3', 'imagekit']).default('local'),
  LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
  SIGNED_URL_EXPIRY_SECONDS: z.coerce.number().int().positive().default(900),

  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),

  GOOGLE_MAPS_API_KEY: z.string().optional(),

  IMAGEKIT_ID: z.string().optional(),
  IMAGEKIT_PUBLIC_KEY: z.string().optional(),
  IMAGEKIT_PRIVATE_KEY: z.string().optional(),
  IMAGEKIT_URL_ENDPOINT: z.string().optional(),

  BREVO_API_KEY: z.string().optional(),
  BREVO_SENDER_EMAIL: z.string().email().optional(),
  BREVO_SENDER_NAME: z.string().default('TankerSeva'),
  BREVO_SMS_SENDER: z.string().default('TankerSeva'),
});

export type EnvConfig = z.infer<typeof envSchema>;
export const env: EnvConfig = envSchema.parse(process.env);
