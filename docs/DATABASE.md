# Database Architecture — MongoDB & Mongoose

All financial amounts are persisted in **integer minor currency units (paise)**.

## Collections

| Collection | Purpose | Key Indexes |
| --- | --- | --- |
| `users` | Customer, supplier, driver, admin identities | `{ mobile, role }` unique partial |
| `otp_sessions` | HMAC-SHA256 hashed OTP verification sessions | TTL on `expiresAt` |
| `refresh_tokens` | Rotating refresh token families | `tokenHash` unique, TTL on `expiresAt` |
| `customer_profiles` | Customer saved addresses & booking counts | `savedAddresses.location` `2dsphere` |
| `cities` | City master & financial/water overrides | `code` unique, `center` `2dsphere` |
| `service_zones` | City service zones & slot caps | `{ cityId, code }` unique, `center` `2dsphere` |
| `localities` | Delivery localities inside zones | `{ cityId, name }` unique, `location` `2dsphere` |
| `supplier_profiles` | Supplier KYC, encrypted PAN/bank, reliability metrics | `serviceLocation` `2dsphere`, `{ cityId, verificationStatus, availability }` |
| `supplier_documents` | Document metadata & expiry dates | `supplierId`, `expiryDate` |
| `tankers` | Fleet vehicles, capacity, water eligibility, live location | `vehicleNumber` unique, `{ supplierId, status, capacityLiters }` |
| `drivers` | Driver profiles linked to supplier & user | `{ supplierId, mobile }` unique |
| `bookings` | Parent booking record (`INSTANT` / `SCHEDULED` / `BOTH`) | `bookingCode` unique, `{ cityId, status, createdAt }`, `2dsphere` |
| `booking_items` | Independent drinking / non-drinking tanker requirements | `{ assignedSupplierId, status }`, `{ assignedDriverId, status }` |
| `booking_assignments` | Automatic/manual supplier offers & timeouts | `{ bookingItemId, supplierId, status }` |
| `booking_status_logs` | Immutable booking transition trail | `bookingId`, `bookingItemId` |
| `delivery_tracking` | Active-trip GPS telemetry (90-day TTL retention) | `{ bookingItemId, recordedAt }`, `2dsphere`, TTL |
| `delivery_proofs` | 4-digit OTP verification timestamp, GPS & optional photo | `bookingItemId` unique |
| `pricing_rules` | Effective-dated city/zone/capacity/category rules | `{ cityId, zoneId, waterCategory, capacityLiters, isActive }` |
| `scheduled_slot_configs` | City/zone slot templates, blackouts, cutoffs | `{ cityId, zoneId }` unique |
| `payment_transactions` | Idempotent gateway payment ledger | `idempotencyKey` unique, `gatewayPaymentId` unique |
| `cash_collections` | Direct supplier Cash/UPI balance collections | `bookingItemId` unique |
| `refunds` | Idempotent refund ledger | `idempotencyKey` unique |
| `wallet_accounts` | Supplier Pending / Available / On-Hold / Settled balances | `supplierId` unique |
| `wallet_transactions` | Immutable credit/debit ledger entries | `referenceId` unique |
| `settlements` | Daily settlement payout batches | `batchCode` unique |
| `subscription_plans` | Admin-configured supplier plans & zero-commission quotas | `code` unique |
| `supplier_subscriptions` | Active supplier plans & quota counters | `{ supplierId, status }` |
| `subscription_usage` | Traceable per-booking quota consumption | `bookingItemId` unique |
| `coupons`, `reviews`, `support_tickets`, `notifications`, `admin_roles`, `admin_permissions`, `audit_logs`, `cms_contents`, `system_settings` | Engagement, governance, audit & config | Unique codes & actor indexes |
