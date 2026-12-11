# Architecture overview

A code-level map of DineFlow for developers. For the business-level architecture and rationale see [`architecture.html`](architecture.html) and the decision records in [`adr/`](adr/); domain vocabulary is in the [glossary](../GLOSSARY.md).

```mermaid
flowchart LR
  K[Kiosk page /kiosk] --> SRV
  C[Customer phone /queue/session/...] --> SRV
  ST[Staff] --> SRV
  KD[Kitchen display] --> SRV
  AD[Admin + analytics] --> SRV
  subgraph SRV[DineFlow server - Node, no npm dependencies]
    API["/api/act, login, events (SSE)"] --> ACT[actions.js + engines.js]
    ACT --> DB[(data/demo-db.json)]
  end
  SRV -.optional.-> PA[Power Automate webhook]
```

One server holds **one state**; every screen on every device is a live view of it. Server-Sent Events push each change and the browser reconnects by itself. The same action code (`src/lib/actions.js`) runs on the server (authoritative) and, when no server is present (`npm run dev` without `npm start`, or static hosting), in the browser ("local mode", state in `localStorage`).

## Request flow

1. A screen calls `act(name, args)` from the store (`src/lib/store.jsx`). In server mode that is `POST /api/act`.
2. `server/server.mjs` rate-limits, then `authorize()` checks the caller's role (HttpOnly `dfauth` cookie) or, for customers, the personal-link secret; `sanitize()` strips fields a customer may not send.
3. `commit()` clones the state, runs the action on the clone (a throw leaves the live state untouched), runs `housekeeping()`, bumps `meta.rev`, then persists (debounced 400 ms, atomic rename), broadcasts to all SSE clients and checks webhook alerts.
4. Each SSE client receives `view(role)`: the state with fields removed according to the role. Views are cached per revision.
5. The store applies a snapshot only if its `rev` is not older than the current one, and `act()` resolves once the screen has caught up to the action's revision.

A 5-second timer on the server (and in local mode, in the browser) runs `housekeeping()` so time-based rules fire without a user action: no-show expiry, cleaning completion, releasing scheduled dishes to the kitchen, re-planning pre-orders when the expected seating time moves, retraining the prep-time model after 25 new finished dishes.

## Layout

| Path | Role |
|---|---|
| `server/server.mjs` | HTTP server: static files, `/api/*`, SSE, roles, per-role redaction, simulated payment check, webhooks, JSON-file persistence. Imports `src/lib` so server and browser share one rule set. |
| `src/lib/engines.js` | Pure functions: wait prediction, fair seating, kitchen lanes, dish and order estimates, pre-order scheduler |
| `src/lib/actions.js` | Every state change, with validation; `housekeeping()` |
| `src/lib/admin-actions.js` | Admin-only actions: ingredients, stock, categories, floor plan, model, loyalty |
| `src/lib/inventory.js` | Recipes, stock checks, deduction and restock, portions left, daily usage |
| `src/lib/ml.js` | Ridge-regression prep-time model: training, 80/20 scoring, prediction |
| `src/lib/loyalty.js` | Points, tiers, rewards keyed by phone number |
| `src/lib/analytics.js` | KPI calculations from the same state |
| `src/lib/seed.js` | Demo restaurant, generated 10-day history, live evening scenario |
| `src/lib/store.jsx` | Client store: server mode (SSE + `/api/act`) or local mode (`localStorage`) |
| `src/lib/sync.js` | Optional Supabase mirror for local mode (off unless `VITE_SUPABASE_*` are set) |
| `src/lib/util.js` | Formatting, phone normalisation, session-token generation, seeded RNG |
| `src/pages/`, `src/components/` | Customer, staff, kitchen, kiosk and admin screens |
| `index.html`, `kiosk.html` | The two Vite entry pages (`vite.config.js`) |
| `scripts/launchers/` | One-click launchers per OS (`.bat`, `.command`, `.sh`) |
| `scripts/*.mjs` | Node scripts behind the launchers (`launch`, `online`, `stop`, `reset`) |
| `scripts/test-*.mjs`, `scripts/e2e.cjs` | Logic, server/security and multi-device browser tests |
| `db/` | Relational design for a hosted database (not used by the running app) and its seed |
| `data/` | Runtime data, created by the server, git-ignored |

## Key design decisions

Each has a decision record in [`adr/`](adr/).

- **JSON file store, not a database** ([0001](adr/0001-json-file-store-instead-of-database.md)). The SQL files in `db/` are the intended production shape.
- **Queue-to-kitchen scheduler** ([0002](adr/0002-queue-to-kitchen-scheduler.md)): pre-ordered dishes are scheduled backwards from the expected seating time, not cooked early.
- **Prep-time model** ([0003](adr/0003-ridge-regression-prep-time-model.md)): ridge regression in plain JavaScript. Note that the *queue wait* prediction is a rule-based simulation (`simulateQueue`) and is not learned; only the dish durations it consumes can be.
- **Personal queue link and role cookies** ([0004](adr/0004-qr-session-and-httponly-cookie-roles.md)): `newSessionToken()` is 24 random bytes (192 bits, base64url); the URL never contains the phone number; it proves ownership for customer actions on a queue entry and its **pre-order** (table-QR orders have no owner check, see the weaknesses in that ADR), expires, can be reissued by staff, and a duplicate phone number is refused rather than returning the old link.
- **Demo mode, no customer accounts** ([0005](adr/0005-demo-mode-without-customer-accounts.md)).
- **LAN plus optional Cloudflare tunnel** ([0006](adr/0006-lan-and-cloudflare-tunnel-deployment.md)).
- **Power Automate webhook** ([0007](adr/0007-power-automate-webhook-alerts.md)).
- **Table linkage**: `seatEntry` extends the session and links orders to the table, so the same personal link then drives table ordering.
- **Payments**: a simulated Pay button calls `payOrder` with an idempotency key (a double tap cannot pay twice); the server forces mode `demo`. The order, payment record and kitchen tasks are written to the store and pushed to all screens. No provider, no card data.

## Security notes

HttpOnly cookies, login throttling (10 attempts a minute per address), request-size limit (1 MB), path-traversal guard, constant-time PIN comparison, no secrets in browser code. Staff receive everything except the kiosk PIN, recipes, ingredient data and loyalty data; the kitchen and the public never receive phone numbers, customer names, session secrets or payment records. This is a LAN demo server: plain http unless behind a tunnel, no per-user accounts, no audit log, session tokens stored in clear in the JSON store (the SQL design stores a hash).

**Known weaknesses** (read from the code, not exploited; details in [ADR 0004](adr/0004-qr-session-and-httponly-cookie-roles.md)):

- Table-QR orders, their payment and item cancellation have no ownership check in `authorize()`; only pre-orders are tied to the guest's secret. `seatWalkIn` is open to the public while the `demoShortcuts` setting is on.
- `openSession` compares the personal-link secret with `===` rather than the constant-time `safeEqual` used elsewhere.
- Open SSE streams keep the role they had at connect time; logout and login expiry do not close them.
- Rate limits are keyed on the socket address and `X-Forwarded-For` is not read, so behind the Cloudflare tunnel all remote clients probably share one budget (inferred, not tested).
- `data/admin-secret.txt` was committed to git history earlier and must be rotated ([configuration](configuration.md#the-local-data-folder)).

## Known limitations

- **Demo data is synthetic.** The 10-day history is generated from a fixed seed; analytics illustrate what is measured and prove no improvement. The model's accuracy figures on that data are optimistic.
- **Screen pinning is an OS feature.** DineFlow explains Android App Pinning and iOS Guided Access but cannot bypass OS restrictions.
- **Launchers.** The original author reported that only the Linux `.sh` path could be run in their build environment; the shared Node scripts the launchers call were tested. After the move to `scripts/launchers/`, the `.command` and `.sh` start, reset and stop launchers were run from a different working directory on macOS (on a spare port with a temporary data directory) and worked. The `.bat` launchers have not been run: Windows is untested (evidence needed).
- **Not tested against live accounts or networks:** Power Automate, Supabase and the Cloudflare tunnel (the tunnel plumbing was tested with a stand-in). Each fails safe: the demo keeps working.
- **Not hardened internet hosting.** Reservations are not implemented. Prep-time estimates are learned only once at least 40 dishes are finished (otherwise standard times are used).
- **Loyalty is demo-grade:** one account per phone number, no verification (no SMS exists).
- **Inventory is simple:** stock is taken at payment; ingredient yield, partial portions and supplier ordering are not modelled.
- **The SQL files were reviewed, not executed** against a live database, and their header comments predate later additions (see [ADR 0001](adr/0001-json-file-store-instead-of-database.md)).
- **End-to-end test** (`scripts/e2e.cjs`) needs Playwright, which is not a declared dependency, so it does not run on a fresh install.
