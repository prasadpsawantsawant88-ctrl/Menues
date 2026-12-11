# Dish prep times learned with ridge regression in plain JavaScript

Status: accepted (as implemented). Accuracy on real data is unproven (see Consequences).

## Context

Scheduling ([ADR 0002](0002-queue-to-kitchen-scheduler.md)) and every wait estimate need a duration per dish. Each menu item has a standard `prepMin`, scaled by portions and `complexity`. Chefs press Start and Ready, so every finished dish records a measured `actualPrepMin`.

## Options

1. **Standard times only** (kept as the fallback and as the comparison baseline).
2. **Per-dish running average.** Simple, but cannot model peak hours, weekends or portion count, and has no estimate for a new dish.
3. **Ridge regression** (chosen): a linear model with a small penalty, solved exactly by Gaussian elimination in `src/lib/ml.js`.
4. **A machine-learning library or a hosted service.** Would add a dependency or a network call.

## Decision

Option 3. Features: intercept, extra portions, extra portions times complexity, peak hour, weekend (Friday, Saturday, Sunday), peak times complexity, a one-hot for the station, and a one-hot for each dish with at least 3 samples (`MIN_PER_DISH`). The penalty is 0.6 and does not apply to the intercept. No model is trained below 40 finished dishes. It retrains automatically after 25 new finished dishes, or from Admin. Predictions are clamped to between 0.5 and 3 times the standard time. Admin can switch it off (`useAiTimings`).

Accuracy is reported honestly in code: fit on the oldest 80 % of dishes, score on the newest 20 %, compare with the standard-time rule (mean absolute error, RMSE, R squared), then refit on everything for use.

Why this method is evident from the code comments: no libraries, trains in milliseconds, runs in the browser and on the server, exact solution. **Rationale to confirm with team**: why ridge over simpler averages, how the penalty 0.6 and the thresholds 40, 25 and 3 were chosen (no tuning is recorded), and why Friday counts as weekend.

## Consequences

- The shipped history is generated with a hidden pattern, so the demo's accuracy (about 0.8 min error against 3.3 min on a fresh seed) is flattering and says nothing about real kitchens. Claims of improvement need real orders; mark them as assumptions until then.
- Only cooking time is predicted. Waiting for a free chef comes from the kitchen plan.
- The trained model (`state.ml`, weights plus metrics) is part of the state and is sent to all roles so the browser's estimates match the server's; `engines.js` holds the active model in a module-level variable (`setPrepModel`), so those functions are pure only given that setting.
- The queue wait prediction is not learned. Only the dish durations feeding it are.
- Another model type could replace this one if it keeps the `predictPrep(model, item, qty, at)` shape.
