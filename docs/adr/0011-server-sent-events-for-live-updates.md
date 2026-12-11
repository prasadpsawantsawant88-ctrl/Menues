# Server-Sent Events push live state to every screen

Status: accepted (as implemented). Weaknesses are listed under Consequences.

## Context

A kiosk phone, customer phones, the host stand and the kitchen display must all show the same queue and orders within a moment of each change. Changes are made by user actions; screens mostly watch.

## Options

1. **Polling** (each screen asks for state every few seconds). Simple, but delayed and wasteful, and each screen would re-download the state.
2. **WebSockets.** Two-way, but needs more server code (the server is dependency-free Node) and its own reconnect and proxy handling.
3. **Server-Sent Events** (chosen). One-way server push over plain HTTP, with automatic reconnect built into the browser's `EventSource`.
4. **A hosted real-time service (for example Supabase Realtime).** Exists as the optional mirror in `src/lib/sync.js` for browser-only mode ([ADR 0001](0001-json-file-store-instead-of-database.md)); needs an account.

## Decision

Option 3. `GET /api/events` keeps the connection open and writes an `event: state` message containing the whole per-role view (`viewJson(role)`, cached per revision) on every change; a keep-alive comment is sent every 15 s, the client retry hint is 2 s, and at most 300 open streams are accepted (then HTTP 503). Changes still go in as ordinary `POST /api/act` requests. The browser store (`src/lib/store.jsx`) accepts a snapshot only if its `meta.rev` is not older than the current one, waits for the revision returned by an action so a screen has already updated when `act()` resolves, reopens the stream after login or logout (new role, new view), and reopens it after the browser gives up. The response sets `X-Accel-Buffering: no` so proxies do not buffer the stream.

**Rationale to confirm with team**: why SSE rather than WebSockets or polling. The code comments only say it gives "live updates, auto-reconnect".

## Consequences

- Every change sends the full view to every client. This is simple and robust (no diffing, no missed deltas) but grows with the size of the state; the 10-day history is excluded from non-admin views to limit it.
- A stream keeps the role it had when it connected. Logout and login expiry do not close it ([ADR 0004](0004-qr-session-and-httponly-cookie-roles.md)).
- Browsers limit the number of open HTTP/1.1 connections per origin; several tabs on one device may be affected (not tested).
- The 300-stream cap is a fixed limit, not tuned.
- The whole design relies on one server process holding the state ([ADR 0001](0001-json-file-store-instead-of-database.md)); streams cannot be load-balanced across processes.
- Local (browser-only) mode has no stream; tabs of the same browser sync through the `storage` event.
