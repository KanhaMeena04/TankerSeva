# Software Requirement Specification (SRS) — Summary

TankerSeva is a multi-city Water Tanker Booking Marketplace connecting customers with verified drinking and non-drinking water tanker suppliers.

- **Platforms**: Customer Mobile (Expo Android/iOS), Supplier + Driver Mode Mobile (Expo Android/iOS), Customer Web (React + Tailwind), Admin Control Tower (React + Tailwind + Recharts + TanStack Table), Central Backend (Node.js + Express + MongoDB + Redis + Socket.IO).
- **Booking Modes**: Instant (configurable 20% advance default, automatic ranked supplier allocation with 120s timeout) and Scheduled (configurable 50% advance default, slot capacity/blackout/cutoff enforcement, T-2h customer supplier visibility).
- **Water Separation**: Strict separation between Drinking and Non-Drinking tankers. Selecting `BOTH` creates two separate `booking_items` under one parent booking.
- **Financial Integrity**: Integer paise accounting, cryptographic gateway & webhook verification, separate direct Cash/UPI reconciliation, immutable wallet ledger, subscription zero-commission quota consumed on completed eligible items, and daily settlement batching.
