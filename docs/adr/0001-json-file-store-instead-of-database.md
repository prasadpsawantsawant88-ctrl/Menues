# One JSON file as the data store; the SQL schema is a design, not the runtime

Status: accepted (as implemented). Open question: when and whether to migrate to the relational design.

## Context

The whole restaurant (queue, tables, orders, tasks, menu, inventory, loyalty, the trained model) is one JavaScript object. `server/server.mjs` keeps it in memory and writes it to `data/demo-db.json` (debounced 400 ms, written to a temp file then renamed so a crash cannot leave half a file). The repo also contains `db/DATABASE_SCHEMA.sql` and `db/SEED_DATA.sql`, a relational design for Supabase PostgreSQL (row-level security, session tokens stored as hashes, unique active queue entry per customer). Its own header says the React app does not read those tables. `@supabase/supabase-js` is a dependency, but it is imported only by `src/lib/sync.js`, an optional mirror of the whole state into one `demo_state` row for static hosting in browser-only mode. With no `VITE_SUPABASE_*` variables at build time the client is `null`; the production bundle in `dist/` contains no Supabase code or `demo_state` string (observed on a build of this branch), so the dependency is inert for the shipped demo.

## Options

1. **JSON file, single process** (chosen). No install, no account, offline, state is easy to inspect and reset.
2. **PostgreSQL / Supabase** (designed in `db/`, not wired). Real queries, concurrency, hashed tokens, row-level security.
3. **Browser `localStorage` only** (exists as local mode). Cannot share state between a kiosk phone, a customer phone and a laptop.
4. **Supabase mirror of the whole state** (exists in `sync.js`). Shares state across browsers, but only with a Supabase project and an anonymous read/write row, which the schema marks "DEMO ONLY".

## Decision

Use option 1 for the running system and keep option 2 as the documented production path ("replace the JSON file with Postgres behind the same action layer", `docs/architecture-overview.md`). Option 3 and 4 are fallbacks for static hosting.

Evidence in the repo for why: the launchers promise "Demo Mode needs no accounts or keys", and the server has no npm dependencies. **Rationale to confirm with team** for anything beyond that, for example whether a database was ruled out by course time, cost, or the demo setting.

## Consequences

- One writer: a single server process. Running two servers on the same `DATA_DIR` would overwrite each other.
- Every action clones the entire state (`structuredClone`) and every change rewrites the whole file, so cost grows with history size. Fine for a demo, a scaling limit for real use.
- Up to about 400 ms of changes can be lost on a hard crash (normal shutdown flushes).
- A stored database whose `meta.version` is not 1, or that lacks `ingredients` or `layout`, is silently replaced by fresh demo data (`loadOrSeed`). Treat `data/demo-db.json` as disposable.
- Session secrets are stored in clear in the JSON; the SQL design stores hashes.
- Dead weight: `@supabase/supabase-js` and `db/` carry maintenance and comprehension cost without being exercised. The SQL was reviewed, not run, and its header ("13 tables") no longer matches the 22 `create table` statements it contains.
- Because screens and rules only see "state plus actions", swapping the store later means replacing `loadOrSeed`/`persistNow`/`commit` in the server, not the screens.
