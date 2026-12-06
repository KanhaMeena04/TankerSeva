# API Documentation — `/api/v1`

Interactive OpenAPI / Swagger UI is served at `GET /api-docs` (raw JSON at `GET /api-docs.json`).

## Standard Response Envelope

```json
{
  "success": true,
  "message": "OK",
  "data": {},
  "correlationId": "uuid",
  "timestamp": "2026-12-04T12:00:00.000Z"
}
```

## Core Endpoint Groups

- **Auth**: `POST /auth/request-otp`, `POST /auth/verify-otp`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`
- **Customer**: `GET/PATCH /customers/profile`, `GET/POST/DELETE /customers/addresses`, `POST /customers/account-deletion`
- **Cities & Scheduling**: `GET /cities`, `GET /cities/:cityId/zones`, `GET /cities/:cityId/localities`, `GET /scheduling/cities/:cityId/slots`
- **Pricing**: `POST /pricing/quote`, `GET/POST /pricing/rules`
- **Bookings & Supplier Dispatch**: `POST/GET /bookings`, `GET /bookings/:id`, `POST /bookings/:id/cancel`, `GET /bookings/supplier/offers`, `GET /bookings/supplier/items`, `POST /bookings/items/:itemId/accept`, `POST /bookings/items/:itemId/reject`
- **Allocation**: `GET /allocations/candidates/:bookingItemId`, `POST /allocations/auto/:bookingItemId`, `POST /allocations/manual/:bookingItemId`
- **Delivery & Tracking**: `POST /deliveries/:bookingItemId/start`, `PATCH /deliveries/:bookingItemId/status`, `POST /deliveries/:bookingItemId/verify-otp`, `POST /tracking/:bookingItemId/ping`, `GET /tracking/:bookingId`
- **Payments, Collections & Refunds**: `POST /payments/create-order`, `POST /payments/verify`, `POST /payments/webhook`, `GET /payments/my`, `POST /collections/direct`, `POST /refunds`
- **Supplier, Fleet, Drivers, Wallet & Settlements**: `POST /suppliers/register`, `GET /suppliers/dashboard`, `PATCH /suppliers/availability`, `GET/POST /tankers`, `PATCH /tankers/:tankerId/status`, `GET/POST /drivers`, `GET /drivers/me/trips`, `GET /wallets/me`, `GET /settlements/me`, `POST /settlements/run-daily`, `POST /settlements/:id/payout`
- **Subscriptions**: `GET/POST /subscriptions/plans`, `POST /subscriptions/subscribe`, `GET /subscriptions/me`
- **Admin Control Tower**: `GET /admin/dashboard`, `GET/POST/PATCH /admin/cities`, `POST /admin/zones`, `GET/POST /admin/suppliers`, `POST /admin/suppliers/:supplierId/verify`, `GET /admin/customers`, `PATCH /admin/customers/:userId/block`, `GET /admin/bookings`, `GET /admin/fleet`, `POST /admin/wallets/:supplierId/adjust`, `GET /admin/audit-logs`, `GET/PATCH /admin/settings`, `GET /admin/reports/bookings.csv`
