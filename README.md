# Menues: the DineFlow restaurant platform

**DineFlow** is the product: a working demonstration of how a traditional restaurant becomes a digitally managed one. **Menues** is this repository (and the name of the demo restaurant in the seed data). One shared data source connects the customer site, an entrance kiosk page, the staff dashboard, the kitchen display and admin/analytics.

**The differentiator:** the waiting queue is connected to advance ordering and to a kitchen scheduler. A guest who pre-orders while waiting has each dish timed to finish when they are expected to sit down.

This is an MBA Big Data / Digital Transformation group project. The code is a proof of concept; the reasoning behind it is in the documents linked below.

| Kiosk | Customer phone | Staff | Kitchen |
|---|---|---|---|
| ![Kiosk token and QR](docs/screenshots/kiosk-token-qr.png) | ![Customer queue page](docs/screenshots/customer-queue.png) | ![Staff dashboard](docs/screenshots/staff-dashboard.png) | ![Kitchen display](docs/screenshots/kitchen-display.png) |

## Quick start

Needs **Node.js 20 or newer** (https://nodejs.org, LTS) and internet for the first `npm install`. After that DineFlow runs offline on your Wi-Fi.

| Your computer | First time (installs, builds, starts) | Later |
|---|---|---|
| Windows | double-click `scripts\launchers\INSTALL_AND_START.bat` | `scripts\launchers\START_DEMO.bat` |
| macOS | double-click `scripts/launchers/INSTALL_AND_START.command` | `scripts/launchers/START_DEMO.command` |
| Linux | `./scripts/launchers/INSTALL_AND_START.sh` | `./scripts/launchers/START_DEMO.sh` |

Other launchers in the same folder, same three formats: `START_ONLINE` (public https link via a free Cloudflare tunnel, so QR codes open from any network; keep its window open, Ctrl+C goes back to Wi-Fi only; needs internet, no account), `STOP_DEMO` (stops the server, keeps data), `RESET_DEMO` (restores the original evening). If macOS or Linux says "permission denied", run `chmod +x scripts/launchers/*.command scripts/launchers/*.sh`.

Manual alternative: `npm install && npm run build && npm start`.

The launcher checks Node, installs packages, creates `.env`, builds the app, creates and seeds the local database, starts the server, prints the addresses and opens your browser:

```
MAIN:            http://localhost:5173
KIOSK:           http://localhost:5173/kiosk
STAFF:           http://localhost:5173/staff      (staff / 1111)
KITCHEN:         http://localhost:5173/kitchen    (kitchen / 2222)
ADMIN:           http://localhost:5173/admin      (admin / 9999)
MOBILE NETWORK:  http://192.168.1.20:5173         (phones on the same Wi-Fi)
PHONE KIOSK:     http://192.168.1.20:5173/kiosk
```

**Demo Mode needs no accounts or keys.** Data lives in `data/` (git-ignored) and survives restarts. Change the demo PINs before using DineFlow outside a classroom ([configuration](docs/configuration.md)).

## What is implemented

| Area | Features |
|---|---|
| Kiosk (`/kiosk`) | Full-screen, screen wake lock, idle attract screen, touch keypad registration saved straight to the database, token and personal QR, "Simulate customer scan", "Copy customer URL", scanned indicator, connection indicator, kiosk-PIN exit |
| Customer | Personal queue page (groups ahead, wait estimate with confidence, in-app notices), menu with filters/customisation/notes, cart, GST, pre-order, payment, live order tracking, loyalty balance |
| Pre-order | Dishes are scheduled, not cooked early; recalculated if the seating time changes; remove dishes before cooking starts (test refund) |
| Table QR ordering | Per-table QR, repeat orders, per-dish and whole-order estimates, live tracking |
| Staff | Queue, tables, add customer (shows QR), new QR, edit party/seating time, priority, allocate/release, seat, walk-ins, fairness-aware suggestions, notification log |
| Kitchen | Full-screen, by station or by order, Start / Ready / Served, +5 min, Rush, out-of-stock, manual override |
| Admin | Menu with recipes and live margin, inventory, floor-plan editor, prep-time model, loyalty, tables and QR, chefs per station, kiosk PIN, base URL, session lifetime |
| Analytics | 10 KPIs, charts, four process-flow diagrams (`/how-it-works`) |
| Payments | Simulated: press **Pay**, "Payment successful". Optional: [Razorpay in test mode](docs/integrations/razorpay-test-mode.md), where Razorpay shows its own window and the server checks each payment. No real money, and no card data reaches Menues. |
| Alerts (optional) | Power Automate webhook: queue threshold, delayed dish, failed payment, no-show, table available |
| No SMS | There is no SMS code anywhere. Notifications are in-app only. |

## Documentation

| Document | What it is |
|---|---|
| [User guide](docs/user-guide.md) | Customer, host, kitchen and kiosk, with the two QR codes explained |
| [Admin guide](docs/admin-guide.md) | What the owner can change; inventory, prep-time model, loyalty |
| [Demo scenarios](docs/demo-scenarios.md) | Scripted walk-throughs for a presentation |
| [Configuration](docs/configuration.md) | Environment variables, settings, `data/` folder, npm scripts |
| [Architecture overview](docs/architecture-overview.md) | Code-level map, request flow, security notes, known limitations |
| [Power Automate integration](docs/integrations/power-automate.md) | Webhook alerts |
| [Alerts and the daily KPI feed](docs/integrations/alerts-and-kpis.md) | Alert events, keys and retries; the KPI feed for n8n |
| [Glossary](GLOSSARY.md) | Domain terms as used in the code |
| [Decision records](docs/adr/README.md) | Why the system is built the way it is |
| [Product requirements (PRD)](docs/prd.html) | Business case and requirements |
| [Architecture (solution view)](docs/architecture.html) | Solution architecture and technology choices |
| [Research](docs/research/) | Background research |
| [Guidelines compliance](docs/guidelines-compliance.html) | How the project maps to the course guidelines |
| [`db/`](db/DATABASE_SCHEMA.sql) | Relational design and seed SQL for a hosted database (not used by the running app) |

## Repository layout

```
README.md  CLAUDE.md  GLOSSARY.md
package.json  vite.config.js  index.html  kiosk.html  .env.example
src/         React 19 + Vite frontend; src/lib holds the rules shared with the server
server/      server.mjs: the one Node server (API, live updates, roles, persistence)
scripts/     launch/stop/reset/online scripts, tests, and launchers/ (.bat .command .sh)
db/          SQL schema and seed for a future hosted database (not wired)
docs/        guides, decision records (adr/), screenshots
public/      static assets
data/        runtime data, created on first start, git-ignored
```

## Security model (local server)

- Roles (staff / kitchen / admin) are checked on the server with an HttpOnly cookie. The kitchen and public never receive phone numbers, session secrets or payment records; staff, kitchen and public never receive recipes, ingredient prices, stock history or loyalty balances.
- Actions on a queue entry and its pre-order need the guest's personal secret as proof. A duplicate phone number is refused (an existing link is never handed over). Table-QR orders have no such owner check (known weakness, see [ADR 0004](docs/adr/0004-qr-session-and-httponly-cookie-roles.md)).
- **Rotate the admin secret.** `data/admin-secret.txt` (the local secret that protects the reset and tunnel endpoints) was committed to this repository's git history before `data/` was ignored. Treat the old value as exposed: stop the server, delete `data/admin-secret.txt`, start again, and the server writes a new random one.
- Login throttling, request size limits, path-traversal guard.
- This is a LAN demo server, not hardened internet hosting. Details and limits: [architecture overview](docs/architecture-overview.md#security-notes).

## Tests

```bash
npm test                    # 116 logic checks, then 94 server/API/security checks
npm run build && node scripts/e2e.cjs   # multi-device browser test: needs Playwright, which is not installed by npm install
```

## Honest limitations

- **Demo data is synthetic.** The 10-day history is generated from a fixed seed; analytics illustrate what is measured and prove no improvement.
- Not tested against live accounts: Power Automate, Supabase and the Cloudflare tunnel. Each fails safe.
- Loyalty points are demo-grade (no phone verification); payments are simulated; reservations are not implemented.
- The Windows `.bat` launchers have not been run on Windows (the macOS and Linux launchers were run on macOS after the restructuring; see the [architecture overview](docs/architecture-overview.md#known-limitations)).

The full list is in the [architecture overview](docs/architecture-overview.md#known-limitations).

## Troubleshooting

| Problem | Fix |
|---|---|
| "Node.js is not installed" | Install the LTS from nodejs.org, run the launcher again |
| Phone cannot open the MOBILE NETWORK address | Same Wi-Fi? Guest or "client isolation" Wi-Fi blocks phones. Allow Node through the Windows firewall when asked (Private networks). Or use your phone's hotspot for the laptop. |
| Wrong address in QR codes | Admin, Kitchen & settings, Public base URL (or `PUBLIC_BASE_URL` in `.env`) |
| "Port 5173 already in use" | Run `STOP_DEMO`, or set `PORT` in `.env` |
| Something odd | `RESET_DEMO`; logs are in `data/server.log` |

## AI-assisted development

Parts of the implementation of this application were written with AI coding assistants (**TODO for the team:** name the specific tools the original author used and for which parts of the code; this README does not know). The restructuring of this repository and the documentation in `docs/`, `GLOSSARY.md`, `CLAUDE.md` and this README were prepared with Claude Code (Anthropic), working on instructions from the team and without changing the application's behaviour.

The team makes and owns the decisions, the design and the solution; AI is used as an enabler, not the decision-maker (course Guideline 8). The decision records state where the repository does not show why a choice was made ("Rationale to confirm with team"); the team is responsible for reviewing and completing those records.
