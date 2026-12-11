# Run on the laptop; LAN by default, optional Cloudflare quick tunnel

Status: accepted (as implemented).

## Context

The demo needs one shared state reachable by a kiosk phone, customer phones, and staff and kitchen screens. QR codes must open on a phone, so they cannot point to `localhost`. The server is stateful (in-memory state plus Server-Sent Events), see [ADR 0001](0001-json-file-store-instead-of-database.md).

## Options

1. **Laptop server on the local Wi-Fi** (default). No internet needed after install; phones must be on the same Wi-Fi, and guest networks that isolate clients break it.
2. **Laptop server plus a Cloudflare quick tunnel** (`START_ONLINE`). Free, no account, public https address, so any phone on any network can scan; the address changes every run and there is no uptime guarantee.
3. **A static or serverless host (Vercel, Cloudflare Pages).** The repo's own reasoning (kiosk guide, now merged into the [user guide](../user-guide.md)): those hosts serve static sites or short functions, while DineFlow needs one always-running server holding the shared queue and live updates, so each visitor would get their own empty data. `public/_redirects` and the browser-only local mode suggest static hosting was considered for a non-shared variant.
4. **A small always-on host or a named tunnel with a domain.** Permanent address; not set up in this project.

## Decision

Options 1 and 2, with 4 supported through configuration: the QR base URL is resolved in this order: Admin "Public base URL", the tunnel address, `PUBLIC_BASE_URL` in `.env`, the laptop's first private IPv4 address (192.168.x first, then 10.x, then 172.16-31.x), `localhost` as a last resort. The tunnel address is kept in server memory only, so a dead address never stays in saved data. `cloudflared` is an optional npm dependency that downloads the tunnel binary on first use; `CLOUDFLARED_BIN` or a binary on the PATH takes precedence. The tunnel is pushed to the server through a local endpoint protected by a secret file (`data/admin-secret.txt`).

**Rationale to confirm with team**: why Cloudflare rather than another tunnel tool.

## Consequences

- The laptop is the server: if it sleeps or loses Wi-Fi, the restaurant is down. The kiosk shows a "Reconnecting" bar and recovers.
- On LAN the app speaks plain http; behind the tunnel it is https (cookies set `Secure` when `x-forwarded-proto` is https).
- A quick tunnel exposes the whole app, including `/staff`, `/kitchen` and `/admin` login pages, to the internet; the only protection is the PINs. Change them first.
- The tunnel path was tested only with a stand-in in the build environment.
- This is not hardened internet hosting.
