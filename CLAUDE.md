# CLAUDE.md

DineFlow is a queue-to-kitchen platform for one restaurant: a guest joins a queue at a kiosk, pre-orders from their phone, and the kitchen schedules each dish to finish when the guest is expected to sit down. It is an MBA group project (Big Data / Digital Transformation); the grading guidelines value the team's reasoning over the code, so keep docs and decisions honest and traceable.

## Naming

- **DineFlow** is the product. **Menues** is the repository, and also the demo restaurant's name in the seed data. Keep both; rename neither (`package.json` name stays `dineflow`).
- Domain words are defined in `GLOSSARY.md`. "Session" is ambiguous: say *seating session* (table occupancy) or *personal link* (the guest's QR secret).

## Branch rule

This branch (`refactor/restructure-and-docs`) is structure and documentation only. No behaviour, API, route, data-format or dependency changes. Do not commit secrets: `data/` is git-ignored and `data/admin-secret.txt` must be rotated, it was committed earlier.

## Commands

```
npm install
npm run build                  # Vite -> dist/ (a chunk-size warning is expected)
npm start                      # server on :5173, serves dist/
npm run dev                    # Vite on :5170, proxies /api to :5173
node scripts/test-engines.mjs  # 116 checks, pure logic
node scripts/test-server.mjs   # 94 checks, spawns its own server on :5199
node scripts/e2e.cjs           # multi-device browser test: fails with MODULE_NOT_FOUND 'playwright' (not a dependency)
```

`npm test` runs the first two tests. Run a build before the e2e test. Launchers for end users are in `scripts/launchers/`.

## Where things live

- `src/lib/` holds all rules (`actions.js`, `engines.js`, `ml.js`, `inventory.js`, `loyalty.js`, `seed.js`). It runs **both** in the browser and inside `server/server.mjs`, so keep it free of Node-only and browser-only APIs.
- `server/server.mjs` is the only server file: roles, per-role redaction, SSE, persistence to `data/demo-db.json`, webhook alerts.
- `src/lib/store.jsx` is the client store (server mode or browser-only local mode); `src/pages/`, `src/components/` are screens.
- Vite entry pages `index.html` and `kiosk.html` stay at the root (`vite.config.js`).
- `db/*.sql` is an unexecuted production design. The running app does not use it.
- Every state change goes through an action in `ACTIONS` (`src/lib/actions.js`); a new customer-facing action also needs listing in `PUBLIC_ACTIONS` and a check in `authorize()` in the server, or customers are refused.

## Docs

`README.md` is the entry point. Guides in `docs/`: `user-guide.md`, `admin-guide.md`, `demo-scenarios.md`, `configuration.md`, `architecture-overview.md`, `integrations/power-automate.md`. Decisions: `docs/adr/`. Vocabulary: `GLOSSARY.md`. Project deliverables written separately: `docs/prd.html`, `docs/architecture.html`, `docs/guidelines-compliance.html`, `docs/research/`. Unsourced claims in docs are marked "Assumption" or "Evidence needed".
