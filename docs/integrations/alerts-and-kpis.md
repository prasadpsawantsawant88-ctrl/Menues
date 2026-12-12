# Alerts and the daily KPI feed (n8n, Power Automate)

DineFlow talks to automation tools in two directions, and both are off unless configured:

- **Alerts out.** The server POSTs a small JSON event to one webhook address whenever something the team should know about happens: a table is free, a dish is late, a payment failed, and so on. An n8n workflow (or a Power Automate flow) receives it and passes it on, for example to a Telegram group or a Google Sheet.
- **KPIs in.** An automation tool can read one day's totals from `GET /api/integrations/daily-kpis`, for example to have Gemini write an end-of-day summary for the manager.

Code: `server/alerts.mjs` (delivery), `checkAlerts()` and `sendAlert()` in `server/server.mjs` (when to alert), `src/lib/kpis.js` (the totals). The ready-made n8n workflow: [integrations/n8n](../../integrations/n8n/README.md). Tests: `npm run test:server` and `npm run test:engines`.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `ALERT_WEBHOOK_URL` | none | Where alerts are POSTed, e.g. an n8n **Webhook** node's production URL. Must be `https://` in a public deployment. The older name `POWER_AUTOMATE_WEBHOOK_URL` still works. |
| `ALERT_WEBHOOK_KEY` | none | Sent with every alert in the `X-Menues-Key` header, so the receiver can reject alerts that did not come from this app (in n8n: Webhook node → Authentication → *Header Auth*, name `X-Menues-Key`). At least 24 characters. |
| `INTEGRATION_API_KEY` | none | The key a tool must send in `X-Menues-Key` to read the daily KPIs. Unset means the endpoint does not exist (404). At least 24 characters. Use a different value from `ALERT_WEBHOOK_KEY`. |
| `MENUES_TIME_ZONE` | `Asia/Kolkata` | Which calendar day "today" means for the KPI feed |

All of these are secrets except the time zone. They stay on the server: put them in `.env` locally, or in the hosting service's environment settings. Never commit them. One way to make a key: `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`.

## Alerts

Every alert is one JSON POST:

```json
{ "id": "3f2b0c1e-6a52-4f0e-9a7c-2d4f8b1e9c10", "event": "table_available", "restaurant": "Menues", "at": "2026-12-11T14:05:09.120Z", "table": "T04", "capacity": 4 }
```

Headers: `Content-Type: application/json`, `X-Menues-Key` (when `ALERT_WEBHOOK_KEY` is set) and `X-Menues-Attempt` (1 to 4).

| `event` | When | Extra fields |
|---|---|---|
| `table_available` | A table becomes available again (after cleaning, or set by staff) | `table`, `capacity` |
| `kitchen_order_delayed` | The kitchen presses **+5 min** on a dish (`trigger: "kitchen_flag"`), or a dish has been cooking 3+ minutes past its planned time (`trigger: "overdue"`) | `trigger`, `dish`, `station`, `table`, `minutesLate`, and `totalDelayMin` for flags |
| `payment_failed` | A payment is declined. In the demo, use **Simulate a failed payment (demo)** in the payment window | `order`, `amount` |
| `customer_no_show` | A group was called to a table but did not arrive within the grace period | `token` (the queue number, e.g. Q024), `partySize`, `table` |
| `queue_threshold_exceeded` | Waiting groups reach *Long-queue alert at* (Admin setting, default 6). Fires once until the queue drops below it again | `waiting`, `threshold` |

**What an alert never contains:** phone numbers, names, personal-link secrets, PINs or customer ids. The tests check this.

**Delivery.** The restaurant never waits for an alert, and a failed alert never affects the restaurant. A failed delivery (no answer within 10 s, or a non-2xx reply) is retried after 30 s, then 90 s, then 120 s, about four minutes in all; a free-tier n8n that has gone to sleep can take two minutes to wake up. A retry carries the **same `id`**, so the receiver should drop duplicates by `id`. At most 200 alerts wait for delivery at once; beyond that new ones are dropped. On the first check after a server start, existing table states and no-shows are remembered without alerting.

### Triggering each alert live (class demo)

| Alert | How to trigger it |
|---|---|
| `table_available` | Staff: **Guests left** on a table, then mark it available (or wait out the cleaning time) |
| `kitchen_order_delayed` | Kitchen: **+5 min** on any scheduled or cooking dish. Instant |
| `payment_failed` | Guest: **Simulate a failed payment (demo)** in the payment window. Needs *Demo shortcuts* ticked in Admin → Kitchen & restaurant settings (on by default); untick it for a real pilot |
| `queue_threshold_exceeded` | Admin → Kitchen & restaurant settings: set *Long-queue alert at* low (e.g. 3), then let a few people join |
| `customer_no_show` | Admin → Kitchen & restaurant settings: set *Queue grace period* to 1 min and keep *Automatically release the table…* ticked. Staff: give a waiting group a table and do not seat them |

## Daily KPI feed

```
GET /api/integrations/daily-kpis?date=2026-12-11
X-Menues-Key: <INTEGRATION_API_KEY>
```

`date` is optional (default: today in `MENUES_TIME_ZONE`). The answer is totals for that day only:

```json
{
  "ok": true, "date": "2026-12-11", "timeZone": "Asia/Kolkata", "source": "live-demo", "generatedAt": "…",
  "queue":   { "joined": 12, "seated": 9, "noShows": 1, "cancelled": 1, "waitingNow": 2, "avgWaitMin": 14.5, "p90WaitMin": 26 },
  "tables":  { "partiesSeated": 10, "covers": 31, "partiesLeft": 6, "avgDiningMin": 52.3 },
  "orders":  { "paid": 14, "currency": "INR", "grossRevenue": 9870, "refunds": 210, "netRevenue": 9660, "avgOrderValue": 705, "topDishes": [{ "name": "Butter Naan", "qty": 18 }] },
  "kitchen": { "dishesStarted": 40, "lateDishes": 3, "delaysFlagged": 2 },
  "payments": { "failed": 1 }
}
```

(The numbers above are an illustration of the format, not results.)

- **Live data only.** The 10 days of synthetic seed history are left out, so `source` is always `live-demo`.
- **No personal data.** The feed is totals only: no names, phone numbers, personal links or customer ids.
- **Definitions.** A dish is *late* when it cooked more than 3 minutes past its planned time, the same rule as the alert. *p90 wait* is the 90th-percentile wait from joining the queue to being seated. *Net revenue* is gross revenue (paid orders) minus refunds. Amounts are whole rupees.
- **Safe to call.** It is read-only and limited to 30 calls a minute. A missing or wrong key gives 401, and a malformed date gives 400.
