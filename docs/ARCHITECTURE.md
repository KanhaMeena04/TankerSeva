# System Architecture — TankerSeva

## Overview

TankerSeva uses a modular monolithic Node.js/Express backend backed by MongoDB (Mongoose), Redis (distributed locks & optional BullMQ queues), and Socket.IO for real-time dispatch offers and GPS tracking.

```mermaid
flowchart LR
  CM["Customer Mobile (Expo 56)"] --> API
  SM["Supplier + Driver Mobile (Expo 56)"] --> API
  CW["Customer Web (React)"] --> API
  AW["Admin Control Tower (React)"] --> API

  API["Express REST /api/v1 + Socket.IO"] --> ENG["Core Engines"]
  subgraph ENG["Backend Domain Engines"]
    B["Booking Engine"]
    A["Allocation Engine"]
    P["Pricing & Scheduling"]
    PAY["Payment & Refund"]
    WAL["Wallet & Settlement"]
    TRK["GPS & OTP Delivery"]
  end
  ENG --> DB[("MongoDB + 2dsphere")]
  ENG --> RD[("Redis Locks & Queues")]
```

## Key Architectural Principles

1. **Single Source of Business Truth**: All pricing, advance percentages, eligibility checks, T-2h visibility masking, OTP verification, commission deductions, and subscription quota consumption live strictly in backend services (`backend/src/modules/*/service.ts`).
2. **Route → Middleware → Controller/Handler → Service → Model**: Route handlers validate inputs via `@tankerseva/shared-schemas`, enforce authentication/RBAC via middleware, and delegate to domain services.
3. **Exact Monetary Accounting**: All monetary values are stored and calculated as integer minor units (paise for INR), preventing floating-point rounding discrepancies.
4. **Concurrency Safety**: Instant supplier acceptance uses distributed locks (`acquireDistributedLock`) plus conditional atomic MongoDB `findOneAndUpdate` on both `BookingItem` and `Tanker` so two suppliers can never lock the same booking item or vehicle simultaneously.
5. **Multi-City Configuration-Driven Expansion**: Cities, service zones, localities, pricing rules, slot capacities, advance percentages, and commissions are persisted in MongoDB and managed through Admin Control Tower without code changes.
