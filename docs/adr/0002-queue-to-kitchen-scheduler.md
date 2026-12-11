# Pre-orders are scheduled backwards from the expected seating time

Status: accepted (as implemented).

## Context

A waiting guest can pre-order and pay from their phone. The product's stated differentiator (README) is that the waiting queue is connected to advance ordering and to the kitchen, so that food is ready when the guest sits down. Two things are uncertain at order time: when the guest will be seated, and how busy each station will be.

## Options

1. **Send to the kitchen at payment.** Simple, but food waits and goes cold while the guest still queues.
2. **Send to the kitchen when the guest is seated.** Nothing is wasted, but the guest then waits for the food as for any walk-in, which removes the benefit.
3. **Schedule each dish backwards from the expected seating time** (chosen).

## Decision

Option 3, in `src/lib/engines.js` (`schedulePreorderTasks`):

- Expected seating time comes from `simulateQueue`, a rule-based walk through the queue that gives each group the table that frees up first, with a penalty for spare seats and for zone mismatch.
- Target = seating time + `readyOffsetMinutes` (default 0). For each dish, longest first, the latest start is target minus its duration (`itemDuration`).
- Kitchen capacity is modelled as one timeline ("lane") per chef per station (`computeKitchenPlan`). If the ideal slot is taken, the dish moves earlier, but never by more than `maxEarlyMinutes` (default 10).
- If that is impossible the dish starts as soon as a chef is free and carries a `delayMin`.
- Dishes stay `scheduled` until their start time (`housekeeping`, every 5 s), then become `received`. When the guest is seated, anything still scheduled is released at once.
- If the expected seating time drifts by a minute or more, the schedule is recomputed. A kitchen override (starting a scheduled dish early, or `+5 min`) marks the dish `override`, and overridden dishes are no longer rescheduled.
- A fairness rule (`maxSkips`, best fit within 2 spare seats) decides who gets a freed table, which in turn drives the seating forecast.

**Rationale to confirm with team**: why these numbers (90 s per spare seat, `maxEarlyMinutes` 10, 30 s search step) were chosen; they are not documented as tuned and are demo parameters.

## Consequences

- Correctness of the schedule depends on the seating forecast, which is rule-based and gets less confident with each group ahead (`confidence` in `ruleBasedWaitModel`). Late seating means dishes may wait; early seating means the guest waits for the remainder.
- The scheduler depends on dish durations; with the ridge model ([ADR 0003](0003-ridge-regression-prep-time-model.md)) they are learned, otherwise standard times with a per-portion multiplier.
- The planning code is pure (state in, plan out), which makes it testable in `scripts/test-engines.mjs` without a server.
- No reservations: `reservationsEnabled` is `false` and unimplemented, so only queue-based seating is forecast.
