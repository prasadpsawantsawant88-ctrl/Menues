# Power Automate (optional)

DineFlow can post alerts to a Microsoft Power Automate flow. **Off by default; the demo needs none of this.** Design reasoning: [ADR 0007](../adr/0007-power-automate-webhook-alerts.md).

1. In Power Automate create a flow with the trigger **When an HTTP request is received**. Copy its URL.
2. Put it in `.env`: `POWER_AUTOMATE_WEBHOOK_URL=https://prod-…` and restart (`STOP_DEMO`, `START_DEMO`).
3. Add actions as you like (Teams message, email, Excel row). The URL is a secret: it stays on the server and is never sent to a browser (the browser only learns whether it is set, via `/api/config`).

Each alert is a JSON POST. Common fields: `event`, `restaurant` (the restaurant name setting), `at` (ISO time), then event-specific fields.

```json
{ "event": "queue_threshold_exceeded", "restaurant": "Menues", "at": "2026-11-07T17:30:00.000Z", "waiting": 7, "threshold": 6 }
```

| `event` | When | Extra fields |
|---|---|---|
| `queue_threshold_exceeded` | Waiting groups reach the threshold (Admin setting, default 6); fires once until the queue drops below it again | `waiting`, `threshold` |
| `kitchen_order_delayed` | A dish has been preparing 3+ minutes longer than its expected duration | `dish`, `station`, `table`, `minutesLate` |
| `payment_failed` | A payment call fails with `outcome: 'fail'` (the simulated Pay button always sends success, so this fires only for direct API calls) | `order`, `amount` |
| `customer_no_show` | A called group did not arrive in time | `token`, `partySize`, `table` |
| `table_available` | A table changes to available from another status | `table`, `capacity` |

Failures to reach Power Automate are ignored (5 s timeout) and never affect the restaurant. On the first check after server start, existing table states and no-shows are remembered without alerting.

**Test status.** Not tested against a live flow. `table_available`, `queue_threshold_exceeded` and `payment_failed` are verified against a local mock receiver in `npm run test:server`; `kitchen_order_delayed` and `customer_no_show` are implemented but not exercised by the tests. Code: `checkAlerts()` and `sendAlert()` in `server/server.mjs`.
