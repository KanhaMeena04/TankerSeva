# TankerSeva — Multi-City Water Tanker Booking Marketplace

Production-ready full-stack monorepo connecting customers with verified drinking and non-drinking water tanker suppliers across multiple cities.

## Monorepo Architecture

```text
water-tanker-marketplace/
├── apps/
│   ├── customer-mobile/     # React Native (Expo SDK 56 + Expo Router) Customer App
│   ├── supplier-mobile/     # React Native (Expo SDK 56 + Expo Router) Supplier + Driver Mode App
│   ├── customer-web/        # React + TypeScript + Tailwind Responsive Customer Web App
│   └── admin-web/           # React + TypeScript + Recharts + TanStack Table Admin Control Tower
├── backend/                 # Node.js + Express + TypeScript + Mongoose + Socket.IO + BullMQ/Redis
├── packages/
│   ├── shared-constants/    # Roles, RBAC permissions, statuses, tanker capacities, socket events
│   ├── shared-types/        # DTOs & exact minor-currency (paise) integer money helpers
│   ├── shared-schemas/      # Zod validation schemas shared across backend, web, and mobile
│   ├── api-client/          # Typed fetch HTTP client with refresh-token rotation
│   └── eslint-config/       # Shared ESLint 9 flat TypeScript config
├── infrastructure/          # Dockerfiles & Nginx reverse proxy
├── docs/                    # Architecture, Database, API, RBAC, Flows, Deployment, Testing docs
└── .github/workflows/       # GitHub Actions CI pipeline
```

## Quick Start

```bash
# 1. Install all workspace dependencies
pnpm install

# 2. Build shared packages
pnpm build:packages

# 3. Copy environment template
cp .env.example backend/.env

# 4. Start MongoDB & Redis (Docker)
docker compose up -d mongodb redis

# 5. Seed initial cities, pricing rules, plans, and demo accounts
pnpm seed

# 6. Run backend & frontends
pnpm dev:backend
pnpm dev:customer-web
pnpm dev:admin-web
pnpm dev:customer-mobile
pnpm dev:supplier-mobile
```

## Key Commands

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Run workspace dev servers via Turborepo |
| `pnpm build` | Build shared packages, backend, customer-web, and admin-web |
| `pnpm test` | Run Vitest unit + Supertest + mongodb-memory-server integration/E2E suite |
| `pnpm typecheck` | Strict TypeScript type-checking across all workspaces |
| `pnpm lint` | Run ESLint across workspaces |
| `pnpm seed` | Seed cities, zones, pricing rules, subscription plans, and demo users |

## Seeded Accounts (Development / Testing)

- **Super Admin**: `superadmin@tankerseva.in` / `Admin@12345`
- **Jaipur City Admin**: `jaipur.admin@tankerseva.in` / `CityAdmin@123`
- **Supplier Owner**: `supplier@tankerseva.in` / `Supplier@123`
- **Driver**: `+919822223333` / `123456`
- **Customer**: `+919876543210` (OTP login or `Customer@123`)

## Documentation Index

- [SRS](file:///docs/SRS.md)
- [Architecture](file:///docs/ARCHITECTURE.md)
- [Database Design](file:///docs/DATABASE.md)
- [API Documentation](file:///docs/API_DOCUMENTATION.md)
- [Booking Flow](file:///docs/BOOKING_FLOW.md)
- [Payment & Wallet Flow](file:///docs/PAYMENT_FLOW.md)
- [RBAC Specification](file:///docs/RBAC.md)
- [Environment Setup](file:///docs/ENVIRONMENT_SETUP.md)
- [Deployment Guide](file:///docs/DEPLOYMENT.md)
- [Testing Guide](file:///docs/TESTING.md)
- [Troubleshooting](file:///docs/TROUBLESHOOTING.md)
