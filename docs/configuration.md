# Configuration

All settings are optional. Put them in `.env` (the launchers create it from [`.env.example`](../.env.example) on first run) and restart (`STOP_DEMO`, then `START_DEMO`) after changes. With nothing set, DineFlow runs fully in Demo Mode with a local database file and no accounts.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `5173` | Port the app runs on |
| `HOST` | `0.0.0.0` | Interface to listen on (0.0.0.0 = reachable from phones) |
| `PUBLIC_BASE_URL` | auto (Wi-Fi address) | Address printed in QR codes. Set for an https tunnel or hosted site. Admin, Kitchen & settings, *Public base URL* overrides it. |
| `STAFF_PIN` / `KITCHEN_PIN` / `ADMIN_PIN` | 1111 / 2222 / 9999 | Sign-in PINs (usernames `staff`, `kitchen`, `admin`). The sign-in pages list the demo PINs only while all three are unchanged |
| `ALERT_WEBHOOK_URL` | none | Enables alert webhooks to n8n or Power Automate ([alerts and KPI feed](integrations/alerts-and-kpis.md)). The old name `POWER_AUTOMATE_WEBHOOK_URL` still works. |
| `ALERT_WEBHOOK_KEY` | none | Secret sent with every alert in `X-Menues-Key` (24+ characters) |
| `INTEGRATION_API_KEY` | none | Secret a tool must send to read the daily KPI feed; unset = feed off (24+ characters) |
| `MENUES_TIME_ZONE` | `Asia/Kolkata` | Calendar day used by the daily KPI feed |
| `TRUSTED_PROXY_HOPS` | `1` on Render, else `0` | How many proxies in front of the server to trust when reading the visitor's address from `X-Forwarded-For` (used for rate limits). Leave unset on Render |
| `MENUES_SPLIT_PAYMENTS` | `false` | Allows paying one order in several goes. Unfinished and not shown in any screen; leave off |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | none | Turns on Razorpay in test mode ([details](integrations/razorpay-test-mode.md)). Both or neither; only `rzp_test_` keys are accepted |
| `DATA_DIR` | `./data` | Where `demo-db.json`, `admin-secret.txt`, `dineflow.pid` and `server.log` live |
| `CLOUDFLARED_BIN` | auto | Path to your own `cloudflared` program for `START_ONLINE` (otherwise the PATH, then an automatic download) |
| `NO_BROWSER` | none | Set to `1` so the launchers do not open a browser |

Server-side variables are read by `server/server.mjs` and never reach the browser.

Optional static-hosting mirror (build-time, public values only, in `.env.local`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Vite bundles `VITE_*` values into the website code, so only public keys belong there. Not needed for the local demo. See [ADR 0001](adr/0001-json-file-store-instead-of-database.md).

## Settings kept in the database

Changed in Admin, Kitchen & settings (stored in `data/demo-db.json`, defaults from `baseSettings()` in `src/lib/seed.js`): opening hours, dining times per party size, peak hours and multiplier, cleaning and walk-in minutes, grace period, fairness limit (`maxSkips`), GST (default 5 %), kiosk PIN (default `1234`), public base URL, personal-link lifetime (`sessionHours`, default 6), queue alert threshold (default 6), automatic no-show, prep-time AI on/off, loyalty rules.

## The local `data/` folder

Created by the server on first start and ignored by git. Contents:

| File | Purpose |
|---|---|
| `demo-db.json` | The whole restaurant state (the JSON store) |
| `admin-secret.txt` | Local secret that lets the `RESET_DEMO` and `START_ONLINE` scripts call protected endpoints. Never sent to a browser. Treat as a secret. **An earlier version of this file was committed to git history and must be treated as exposed: stop the server, delete the file and start the server again; `server/server.mjs` creates a new random secret when the file is missing.** |
| `dineflow.pid` | Process id, used by `STOP_DEMO` |
| `server.log` | Server output when started by the launchers |

## npm scripts

| Script | Does |
|---|---|
| `npm start` | Run the server (`server/server.mjs`) |
| `npm run launch` / `stop` / `reset` / `online` | The Node scripts behind the launchers in `scripts/launchers/` |
| `npm run dev` | Vite dev server on port 5170 with `/api` proxied to the server on 5173. Without a running server the app uses browser-only local mode. |
| `npm run build` | Production build into `dist/` (the server serves it) |
| `npm test` | All the Node tests: engines, server, n8n workflow, Razorpay |
| `npm run test:e2e` | Multi-device browser test; needs Playwright, which is not a declared dependency |
