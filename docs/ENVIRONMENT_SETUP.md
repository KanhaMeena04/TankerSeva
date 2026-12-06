# Environment Setup

## Prerequisites
- Node.js >= 20.19.4 (tested on Node 24 LTS)
- pnpm >= 9 (`corepack enable` / `pnpm@10.0.0`)
- MongoDB 7+ (or Docker Compose)
- Redis 7+ (optional for local dev; required for multi-instance distributed locks/BullMQ)
- Expo CLI / EAS CLI for mobile builds

## Environment Variables
Copy `.env.example` to `backend/.env` and configure:
- `MONGODB_URI` & `MONGODB_DB_NAME`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OTP_HMAC_SECRET`, `DATA_ENCRYPTION_KEY` (64 hex chars)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `GOOGLE_MAPS_API_KEY`
- `VITE_API_BASE_URL` & `VITE_SOCKET_URL` for `customer-web` and `admin-web`
- `EXPO_PUBLIC_API_BASE_URL` & `EXPO_PUBLIC_SOCKET_URL` for `customer-mobile` and `supplier-mobile`
