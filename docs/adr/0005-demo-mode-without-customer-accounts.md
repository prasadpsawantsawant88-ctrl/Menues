# Demo mode: no customer accounts, no SMS, simulated payments

Status: accepted for the demo; every item below would have to change for real use.

## Context

DineFlow is a proof of concept for a course project (see the [README](../../README.md)). Anyone must be able to run it from a fresh laptop without credentials, and a classroom audience must be able to join using their own phones.

## Options

1. **Real identity and money**: customer accounts with SMS or email verification, a payment provider, live data.
2. **Demo mode** (chosen): the phone number is the only customer identifier, there is no verification, payment is a button, data is generated.

## Decision

- **No customer accounts.** The phone number given at the kiosk or join page identifies a customer (and is the loyalty account key). It is normalised to a 10-digit Indian mobile number (`normalizePhone`). There is no password, app or verification.
- **No SMS anywhere.** Notices are in-app only (`notify`, shown on the guest's own queue page and in the staff log).
- **Simulated payments.** The Pay button calls `payOrder` with an idempotency key; the server overrides the mode to `demo`. No payment provider, no card data, "refunds" are bookkeeping marked as tests.
- **Demo sign-ins.** Three role accounts with default PINs `1111`, `2222`, `9999` and a kiosk PIN `1234`, overridable in `.env` or Admin.
- **Synthetic history.** Ten days of generated orders and members so dashboards and the prep-time model have data; the UI labels analytics as demonstration data.
- The `.env.example` and docs state that settings are optional and that PINs must be changed outside a classroom demo.

**Rationale to confirm with team**: the project brief and scope behind these choices (the repo documents the choices, not the brief).

## Consequences

- Loyalty is open to abuse: anyone who knows a number can register with it.
- Revenue, accuracy and wait figures are not evidence of business value; claims need real data (mark as "Evidence needed").
- Switching to real accounts would touch identity (`customers`, `queue`), the personal-link design ([ADR 0004](0004-qr-session-and-httponly-cookie-roles.md)), payment (`payOrder`) and the data store ([ADR 0001](0001-json-file-store-instead-of-database.md)).
- Default PINs are public in this repository.
