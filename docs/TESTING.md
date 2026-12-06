# Testing Guide

## Test Suite Architecture
- **Unit Tests**: `backend/tests/pricing-wallet.unit.test.ts` (minor currency arithmetic, HMAC OTP verification, Haversine geo math, booking item state transitions).
- **Integration & E2E Acceptance Suite**: `backend/tests/marketplace.e2e.test.ts` running against `mongodb-memory-server` + `supertest` covering `TC-01` through `TC-20` from the SRS.

## Commands
```bash
pnpm test              # Run all tests via Turborepo
pnpm test:backend      # Run backend Vitest suite
pnpm typecheck         # Type-check all packages and apps
pnpm build             # Build packages, backend, customer-web, admin-web
```
