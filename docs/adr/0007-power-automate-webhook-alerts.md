# Optional outbound webhook to Power Automate

Status: accepted (as implemented). Not tested against a live flow.

## Context

Operational events (a long queue, a delayed dish, a failed payment, a no-show, a table freeing up) matter to a manager who is not looking at the screen. The project has no SMS and no email sending, and the project aims to show how digital tools connect to existing business tooling.

## Options

1. **Nothing**: managers watch the dashboards.
2. **Send email or SMS from the server.** Needs credentials and a provider.
3. **An outbound HTTP webhook to Microsoft Power Automate** (chosen), where the business user chooses the action (Teams message, email, Excel row) without code changes.

## Decision

If `POWER_AUTOMATE_WEBHOOK_URL` is set, the server POSTs JSON `{ event, restaurant, at, ... }` for five events (`queue_threshold_exceeded`, `kitchen_order_delayed`, `payment_failed`, `customer_no_show`, `table_available`). Calls are fire-and-forget with a 5 s timeout and errors are ignored, so the integration can never affect the restaurant. The URL lives in `.env` and is never sent to a browser. Payloads contain no phone numbers (asserted in `scripts/test-server.mjs`). Details: [Power Automate integration](../integrations/power-automate.md).

**Rationale to confirm with team**: why Power Automate in particular (for example course tooling or the client context); the repo shows the mechanism but not the motive.

## Consequences

- One-way and best effort: no retry, no queue, no delivery guarantee.
- De-duplication state is in memory (`alertMemory`); after a restart the first check re-baselines without alerting.
- `payment_failed` can only fire through a direct API call, because the Pay button always sends success. Also, the alert triggers only when `outcome` is exactly `fail`, while `payOrder` treats any non-`success` outcome as a failure (a gap, listed as a recommendation).
- Two of five events (`kitchen_order_delayed`, `customer_no_show`) are not covered by automated tests.
- Anyone with the webhook URL can post to the flow, so treat it as a secret.
