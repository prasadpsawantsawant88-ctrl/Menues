# Architecture decision records

Decisions that are hard to reverse, surprising without context, and the result of a real trade-off. Format: status, context, options, decision, consequences.

**How to read these.** The repository does not contain meeting notes or a decision log. Each record states what the code and existing docs show. The "Options" lists describe the realistic alternatives in the design space, reconstructed from the code; they are not a record of what the team actually debated. Where the motive behind a choice is not evident from the repo, the record says **Rationale to confirm with team** instead of guessing.

| # | Decision |
|---|---|
| [0001](0001-json-file-store-instead-of-database.md) | One JSON file as the data store; the SQL schema is a design, not the runtime |
| [0002](0002-queue-to-kitchen-scheduler.md) | Pre-orders are scheduled backwards from the expected seating time |
| [0003](0003-ridge-regression-prep-time-model.md) | Dish prep times learned with ridge regression in plain JavaScript |
| [0004](0004-qr-session-and-httponly-cookie-roles.md) | Customers authenticate with a QR secret; staff roles use an HttpOnly cookie |
| [0005](0005-demo-mode-without-customer-accounts.md) | Demo mode: no customer accounts, no SMS, simulated payments |
| [0006](0006-lan-and-cloudflare-tunnel-deployment.md) | Run on the laptop; LAN by default, optional Cloudflare quick tunnel |
| [0007](0007-power-automate-webhook-alerts.md) | Optional outbound webhook to Power Automate |
| [0008](0008-shared-action-code-server-and-browser.md) | The same action code runs on the server and in the browser |
| [0009](0009-react-and-vite-frontend.md) | React 19 with Vite for the frontend, one app and one kiosk entry page |
| [0010](0010-tailwind-css-styling.md) | Tailwind CSS 4 for styling |
| [0011](0011-server-sent-events-for-live-updates.md) | Server-Sent Events push live state to every screen |
| [0012](0012-recharts-and-qrcode-react.md) | Recharts for charts, qrcode.react for QR codes |
