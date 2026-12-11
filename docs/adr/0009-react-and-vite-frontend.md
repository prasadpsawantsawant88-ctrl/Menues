# React 19 with Vite for the frontend, one app and one kiosk entry page

Status: accepted (as implemented).

## Context

DineFlow has several role-specific screens (customer phone, kiosk, staff, kitchen, admin) that must update live from one shared state ([ADR 0011](0011-server-sent-events-for-live-updates.md)). The rules in `src/lib` are shared between server and browser ([ADR 0008](0008-shared-action-code-server-and-browser.md)), and the app must also be able to run without a server (browser-only local mode). The kiosk should be installable as its own page.

## Options

1. **Server-rendered pages** (templates plus a little JavaScript). No build step, but each live screen needs hand-written DOM updates, and the browser-only local mode and shared rule code would not fit naturally.
2. **A full-stack framework (for example Next.js).** Brings its own server, routing and deployment model; the project already has a small dependency-free Node server.
3. **A client-side single-page app: React with Vite** (chosen), built to static files in `dist/` that the Node server serves.
4. **Another UI library (Vue, Svelte).** Comparable in function; no evidence in the repo about why not.

## Decision

React 19 (`react`, `react-dom`) with React Router 7 for routes, built with Vite (`@vitejs/plugin-react`). `vite.config.js` builds two entry pages, `index.html` (main app) and `kiosk.html` (the kiosk, `src/kiosk-main.jsx`), and a small dev-server plugin maps `/kiosk` to `kiosk.html` so the kiosk can be installed as a separate app. In production the Node server does the same mapping (`serveStatic`) and falls back to `index.html` for client routes. `lucide-react` supplies icons. Both entry pages import the same `StoreProvider`.

The code and docs show what was built, not why. **Rationale to confirm with team**: why React and Vite were chosen over the alternatives (for example team familiarity, or the choice of AI coding assistant), and whether the kiosk had to be a separate page.

## Consequences

- A build step is required before `npm start` (`npm run build`); without `dist/`, the server answers 503 with "has not been built yet".
- The main bundle is large (about 614 kB minified in the build run for this documentation, Vite prints a chunk-size warning). No route-level code splitting is configured, so phones download admin and analytics code too. Splitting by route would reduce it.
- `src/lib` must stay framework-free so the server can import it; only `store.jsx` and the screens depend on React.
- The dev server runs on port 5170 and proxies `/api` to the server on 5173, so both processes are needed for server-mode development.
- Replacing React would mean rewriting `src/pages`, `src/components` and `store.jsx`, but not the rules in `src/lib`.
