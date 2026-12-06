# Booking & Allocation Flow

## Instant Booking
1. Customer requests dynamic quote (`POST /pricing/quote`) and creates booking (`POST /bookings`).
2. Advance payment verification confirms booking and triggers `dispatchNextSupplierOffer` per `BookingItem`.
3. Ranked eligible suppliers (approved, online, city/zone match, available verified tanker, proximity, reliability, subscription priority) receive offers with configurable timeout (`120s`).
4. First supplier acceptance acquires distributed lock and atomically locks `BookingItem` + `Tanker`. Rejection or timeout dispatches next candidate; exhaustion escalates to Operations.
5. Trip start generates 4-digit delivery OTP and enables active-trip GPS pings (`POST /tracking/:id/ping`).
6. OTP verification (`POST /deliveries/:id/verify-otp`) captures proof, releases tanker, and settles ledger.

## Scheduled Booking
- Validates slot capacity, blackout dates, and cutoff minutes.
- Appears in Admin Control Tower queue for manual/auto allocation.
- Masks supplier identity (`supplierDetailsVisible: false`) until T-2 hours (`scheduledVisibilityMinutes`).

## Both-Water Separation
- Selecting `BOTH` creates one parent `Booking` and two separate `BookingItem` records (`DRINKING` and `NON_DRINKING`) with independent pricing, supplier dispatch, GPS tracking, and OTP verification.
