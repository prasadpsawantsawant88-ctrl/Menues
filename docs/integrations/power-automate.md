# Power Automate (optional)

DineFlow can post alerts to a Microsoft Power Automate flow. **Off by default; the demo needs none of this.** Design reasoning: [ADR 0007](../adr/0007-power-automate-webhook-alerts.md).

1. In Power Automate create a flow with the trigger **When an HTTP request is received**. Copy its URL.
2. Put it in `.env`: `ALERT_WEBHOOK_URL=https://prod-…` (the old name `POWER_AUTOMATE_WEBHOOK_URL` also works) and restart (`STOP_DEMO`, `START_DEMO`).
3. Add actions as you like (Teams message, email, Excel row). The URL is a secret: it stays on the server and is never sent to a browser (the browser only learns whether it is set, via `/api/config`).

Payload format, the list of events, retries, the `X-Menues-Key` header and how to trigger each alert in a demo: see [Alerts and the daily KPI feed](alerts-and-kpis.md). For n8n, use the same address setting (`ALERT_WEBHOOK_URL`).
