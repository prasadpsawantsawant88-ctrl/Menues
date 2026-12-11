# The same action code runs on the server and in the browser

Status: accepted (as implemented).

## Context

All business rules (queue, seating, orders, kitchen, inventory, loyalty) are functions in `src/lib/actions.js` of the shape `(state, args, now) => result`, throwing `Error(message)` for invalid input. The app must work with a shared server (kiosk, phones, staff together) and also as a plain static site with no server.

## Options

1. **Rules only on the server; the browser is a thin client.** One implementation, but the app cannot run without a server and the pure engines (estimates) would need an API.
2. **Rules duplicated** in a server language and the browser.
3. **One implementation in browser-compatible JavaScript, imported by both** (chosen).

## Decision

`server/server.mjs` imports `ACTIONS` and `housekeeping` from `src/lib` and treats them as the authority. The client store (`src/lib/store.jsx`) uses the server when `/api/health` answers, otherwise it runs the same `ACTIONS` locally against `localStorage` ("local mode", optionally mirrored via Supabase). Pure planning code (`engines.js`, `inventory.js`, `ml.js`, `loyalty.js`, `analytics.js`) is also used directly by the screens to display estimates. The server never trusts the browser: it reruns every action and applies role checks ([ADR 0004](0004-qr-session-and-httponly-cookie-roles.md)).

**Rationale to confirm with team**: whether local mode was a requirement or a convenience for static hosting and `npm run dev`.

## Consequences

- No rules drift between server and client, and rules are testable in plain Node (`scripts/test-engines.mjs`).
- `src/lib` must stay free of browser-only and server-only APIs, apart from `store.jsx` and `sync.js` which are browser-only by design. Access control lives only in the server, so local mode has no real security (its sign-in is checked in the browser).
- `actions.js` is large (about 980 lines) and mixes queue, order, kitchen and admin concerns; it is a candidate for splitting by concern.
- Module-level state in `engines.js` (the active prep model) makes it process-wide, which is fine for one restaurant per process and wrong for multi-tenant use.
