# Customers authenticate with a QR secret; staff roles use an HttpOnly cookie

Status: accepted (as implemented), with demo-grade limits listed below.

## Context

Customers use their own phones and should not need an app, password or SMS code. Staff, kitchen and admin screens must be protected from customers, and customer phone numbers must not leak to the wrong screens. The server is the authority; the screens are only views.

## Options

1. **Phone number plus SMS or OTP.** Real verification, but needs an SMS provider (none in this project).
2. **Phone number as the key, no proof.** Anyone who types a number acts as that person.
3. **A random secret in the QR code** (chosen for customers).
4. **Individual staff accounts** versus **one account per role** (chosen: three accounts `staff`, `kitchen`, `admin`, PINs from `.env`).

## Decision

- **Customer.** `joinQueue` creates a queue entry with `sessionToken` = 24 random bytes (192 bits, base64url, `newSessionToken` in `src/lib/util.js`), shown as the QR `/queue/session/<secret>`. The URL never contains the phone number. Customer actions tied to a queue entry (cancel, acknowledge a call, create a **pre-order**, pay or cancel an item of a **pre-order**, loyalty lookup) require this secret; `authorize()` checks it with the constant-time `safeEqual`. Secrets expire (`sessionHours`, default 6, extended when seated) and staff can reissue one (`renewSession`). A phone already in the queue is refused rather than handed its existing link, so typing a stranger's number cannot take over their page. The browser keeps the secret in `localStorage` and sends it with each action.
- **Roles.** `POST /api/login` checks username and PIN, issues a random token in the `dfauth` cookie (`HttpOnly; SameSite=Strict; Secure` behind an https proxy), valid 12 hours, held in server memory. Every action is authorised on the server by role (`authorize`): public, kitchen and admin action sets are explicit lists; arguments from customers are reduced to an allowed set (`sanitize`).
- **Redaction.** `view(role)` removes data per role before it is sent or streamed: admin gets everything; staff do not get the kiosk PIN, recipes, ingredient/stock or loyalty data; kitchen and public also lose phone numbers, names, secrets and payment records.
- The kiosk exit PIN is a setting checked by the server (`/api/kiosk-exit`), rate limited.
- **Table-QR orders have no owner.** A `qr` order is tied to a table's active seating session, not to a person: anyone who can reach `/table/<id>` (or call the API) while the table is occupied can create an order for it, pay it and cancel its items. The ownership check in `authorize()` covers only `preorder` orders.

**Rationale to confirm with team**: why shared role PINs rather than individual staff accounts (the code and README call it a LAN demo with no per-user accounts), and the choice of 6 h and 12 h lifetimes.

## Consequences

The design is demo-grade. The following are **known weaknesses** found by reading `server/server.mjs` and `src/lib/actions.js` (not exploited or tested):

- **Table-QR ordering is open** to anyone who can reach the server, as described above. Table ids are short and guessable (`T01` to `T10`). The `seatWalkIn` action is also open to the public while the `demoShortcuts` setting is on (default on).
- **`openSession` compares the secret with `===`** (`src/lib/actions.js`), not with `safeEqual`. Other checks use the constant-time comparison, so this one is inconsistent. A timing attack is impractical against a 192-bit secret over a network, but the inconsistency should be fixed.
- **Open event streams keep the role they had when they connected.** `/api/events` stores the role at connect time and `broadcast()` keeps sending that role's view. Logging out, or the 12-hour login expiring, does not close the stream; the browser reconnects (and re-authenticates) only when the stream drops.
- **Rate limits are keyed on the socket address** (`req.socket.remoteAddress`), and `X-Forwarded-For` is not read. Behind the Cloudflare tunnel, `cloudflared` runs on the same machine, so all remote clients probably share one address (inferred from the code, not tested). Consequences would be one shared login, kiosk-PIN and join budget for everyone, so a single misbehaving client could lock others out, and per-device limiting would not work.

Other consequences:

- The QR secret is a bearer token: anyone who sees the URL (screenshot, shared screen, browser history) can act as that guest until it expires or staff reissues it.
- A guest who loses the link, or whose number is already queued, needs staff to issue a new QR.
- Logins are in memory, so a server restart signs everyone out. There is no audit log and no per-person attribution of staff actions.
- Secrets are stored in clear in the JSON store ([ADR 0001](0001-json-file-store-instead-of-database.md)).
- The route `/queue/:token` (queue entry id such as `Q024`, which the redirect from a personal link uses) shows a status page without the secret; it receives the public view, which has no phone numbers or secrets.
- Changing the PINs in `.env` is required before using DineFlow outside a demo.
