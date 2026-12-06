# Payment, Wallet & Settlement Flow

1. **Advance Payment**: Customer calls `POST /payments/create-order` with `Idempotency-Key`. Backend verifies gateway HMAC signature (`POST /payments/verify` or `POST /payments/webhook`).
2. **Remaining Balance**:
   - **Online Gateway**: Customer pays online; verified via HMAC; triggers `settleItemToSupplierWallet`.
   - **Direct Cash / UPI**: Supplier/Driver records via `POST /collections/direct` creating a `cash_collections` entry and debiting `DIRECT_COLLECTION_ADJUSTMENT` from supplier payable balance so the supplier is never paid twice.
3. **Commission & Subscription Quota**: Active subscription `zeroCommissionQuota` is atomically consumed ONLY on completed eligible bookings (`SubscriptionUsageModel`).
4. **Daily Settlement**: `POST /settlements/run-daily` aggregates available balances into `SettlementModel` batches and moves balance to settled upon payout confirmation.
