# Role-Based Access Control (RBAC)

## Roles & Isolation Rules

| Role | Scope & Data Isolation |
| --- | --- |
| `CUSTOMER` | Accesses only own profile, addresses, bookings, payments, and active tracking |
| `SUPPLIER_OWNER` | Accesses only own business profile, fleet tankers, drivers, offers, wallet, settlements, and subscription |
| `SUPPLIER_STAFF` | Assists supplier operations; excluded from sensitive owner actions where restricted |
| `DRIVER` | Accesses only trips assigned to `driverId`; blocked (`403`) from supplier wallet, commission, and subscriptions |
| `SUPER_ADMIN` | Global unrestricted administrative access across all cities and modules |
| `CITY_ADMIN` | Restricted to `assignedCityIds` enforced by `assertCityScope` in every admin endpoint |
| `OPERATIONS_ADMIN` | Booking oversight, fleet status, allocation, and support |
| `BOOKING_OPERATOR` | Booking lookup, manual allocation, and cancellations |
| `SUPPLIER_MANAGER` | Supplier onboarding, KYC document verification, and fleet oversight |
| `FINANCE_ADMIN` | Payments, refunds, manual wallet adjustments, daily settlement generation & payout approvals |
| `CUSTOMER_SUPPORT` | Customer & supplier ticket resolution and read-only booking/payment lookups |

Every administrative mutation writes an immutable entry to `audit_logs` containing `actorUserId`, `actorRole`, `action`, `resourceType`, `resourceId`, `beforeState`, and `afterState`.
