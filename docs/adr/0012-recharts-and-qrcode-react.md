# Recharts for charts, qrcode.react for QR codes

Status: accepted (as implemented).

## Context

The admin analytics page needs charts (daily orders, revenue trend, popular dishes, station workload, hourly load). The kiosk, staff screen and admin page need to draw QR codes for personal queue links and for printable table QR codes.

## Options

1. **Write SVG charts and the QR encoder by hand.** No dependency, high effort and risk (QR encoding is error-prone).
2. **A general chart library (Chart.js, D3, Recharts and others).** Recharts is declarative and fits React components.
3. **Hosted QR generation (an image URL service).** Would send queue-link secrets to a third party and need internet.

Chosen: `recharts` for charts and `qrcode.react` for QR codes (options 2 and a client-side QR library).

## Decision

- `recharts` is used in one place, `src/pages/Analytics.jsx` (bar, line, area and composed charts inside `ResponsiveContainer`).
- `qrcode.react` is used in two places: `QRCodeSVG` for personal queue QR codes (`src/components/QueueQr.jsx`) and `QRCodeCanvas` for the table QR codes in Admin, Tables & QR, whose canvas is exported as a PNG for printing.
- QR codes are generated in the browser, so the personal-link secret ([ADR 0004](0004-qr-session-and-httponly-cookie-roles.md)) never leaves the devices and the server for a third-party service, and QR generation works offline.

**Rationale to confirm with team**: why these two libraries over alternatives (the repo does not say). The "secret stays local" point above is an inference from the design, not a recorded reason.

## Consequences

- Both are runtime dependencies bundled into what visitors download. Vite warns that a chunk exceeds 500 kB (the main chunk was about 614 kB minified in the build run for this documentation, with Analytics and Recharts included in it). Loading the Analytics page lazily would keep Recharts off customer phones.
- QR error correction level is fixed (`level="M"`), and the QR content is the Public base URL, so a wrong base URL produces working-looking but unusable codes (see Troubleshooting in the README).
- Charts and QR output are visual; the automated tests do not cover them.
