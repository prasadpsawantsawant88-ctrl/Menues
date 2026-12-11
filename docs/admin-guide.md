# Admin guide

What the restaurant owner can change at `/admin` (sign in `admin` / `9999` by default). Everything saves to the shared database and appears on every screen at once.

## Who can do what

| Role | Can |
|---|---|
| Customer (phone, kiosk) | Join the queue, order, pay (simulated), see their **own** loyalty balance through their personal link |
| Staff | Queue, tables, floor plan view, seat guests. Cannot see recipes, ingredient prices or loyalty balances; cannot change menu, settings or stock |
| Kitchen | Dish tickets only |
| Admin | Everything below |

This is enforced on the server, not only hidden in the screens: admin-only actions are refused for other roles, and the data sent to staff, kitchen and public screens has recipes, stock, supplier prices and loyalty records removed (`view()`, `authorize()` in `server/server.mjs`). See [ADR 0004](adr/0004-qr-session-and-httponly-cookie-roles.md).

## Admin screens

The left menu, in the order the app shows it (plus Overview at `/admin`):

1. **Overview**: today's orders and revenue, queue, tables, kitchen workload, shortcuts.
2. **Analytics**: 10 KPI tiles, charts (sales, peak hours, dish popularity, station workload, wait times).
3. **Menu**: add, edit, hide, delete dishes; categories; price; station; prep time; options; photo; **recipe**; live cost and margin.
4. **Inventory**: raw materials with In stock / Running low / Out of stock, uses per day, days left, receive delivery, record waste, stock count, new/edit ingredient, movement history. Dishes that cannot be made are listed as sold out.
5. **Floor plan**: drag-and-drop editor with zones; Save applies it everywhere; tables with guests cannot be removed.
6. **Prep-time AI**: accuracy of the learned cooking times against the standard times, per-dish learned time, retrain, on/off switch.
7. **Loyalty**: programme rules, members (searchable by phone or name, phone masked), adjust points.
8. **Tables & QR**: QR codes for each table (print them), block/unblock.
9. **Kitchen & settings**: chefs per station, opening hours, dining times, GST, kiosk PIN, public base URL, session lifetime.

## Common tasks

1. **Add a dish or change a price.** Menu, *Add dish* or the pencil icon. Fill name, category, station, price and prep time. In *Recipe* add each raw material and how much ONE portion uses; cost and margin update as you type.
2. **Stock.** Inventory, *Receive* when a delivery arrives, *Waste* for spoilage, *Count* after a shelf count. Items marked *Running low* or *Out of stock* are at the top of the shopping list. When something runs out, dishes that need it show *Sold out* to customers.
3. **Floor plan.** Drag tables, click one to change seats, shape or zone, add zones such as *Terrace*, then *Save plan*.
4. **Prep-time AI.** *Retrain now* after a busy week; untick the box to go back to standard times.
5. **Loyalty.** Set points per rupee, welcome bonus, tiers and rewards; search a member by phone or name; *Adjust* to give an apology bonus.
6. **Reset demo data.** Sidebar, *Reset demo data* (same as the `RESET_DEMO` launcher).

## How inventory is connected to dishes

- Recipe = list of `ingredient, quantity per ONE portion` on each dish.
- **Order created** (unpaid): stock is checked, nothing is taken. The whole cart is checked together, because two dishes may share paneer.
- **Payment succeeds**: ingredients are taken out and a "Sold" movement is logged.
- **Item cancelled before cooking**: ingredients are put back ("Order cancelled").
- **Portions left** for a dish = the smallest `floor(stock / quantity)` over its ingredients. At 0 the dish is sold out; at 5 or fewer the menu says "Only N left".
- A dish without a recipe is not tracked and never sells out by itself (the older manual stock count still works).
- Seed data has 32 ingredients and a recipe for all 29 dishes, with a few materials already low or out (fish, cream, coffee, mutton) so the effect can be shown.

Code: `src/lib/inventory.js`.

## How the prep-time estimate is learned

- **Data**: every finished dish records when the chef pressed *Start* and when it became *Ready*.
- **Model**: ridge regression (a linear model with a small penalty), solved exactly in plain JavaScript; no outside service, trains in milliseconds (`src/lib/ml.js`).
- **Inputs**: which dish, its station, number of portions (scaled by complexity), peak hour or not, weekend or not (Friday, Saturday and Sunday count as weekend).
- **Used for**: wait-time estimates on the customer menu, the pre-order schedule (when each dish should start so everything is ready when guests sit down) and the kitchen plan.
- **Safeguards**: predictions are limited to between half and three times the standard time; a dish with fewer than 3 cooks uses its station's effect only; with fewer than 40 finished dishes there is no model and standard times are used; admin can switch it off.
- **Accuracy reporting**: trained on the oldest 80 %, scored on the newest 20 %, and compared with the standard-time rule. It retrains by itself after 25 new finished dishes, or on demand.
- **Limit**: the demo history is generated with a hidden pattern for the model to find, so the accuracy shown in the demo (about 0.8 min average error against 3.3 min for standard times on a fresh seed; the figure shifts slightly with the day of the week) is flattering. On real data expect less. See [ADR 0003](adr/0003-ridge-regression-prep-time-model.md).

## Loyalty by phone number

- The phone number given at the kiosk or on the join page **is** the account. No card, app or password.
- First time: welcome bonus (default 50 points). Every paid order: points = amount x rate x tier multiplier (default 1 point per 10 rupees; Silver x1, Gold x1.25 from 500, Platinum x1.5 from 1500 lifetime points).
- Rewards (default 100 points = 50 off, 250 = 150, 600 = 400) are chosen at checkout of a pre-order. The discount comes off before GST, and points are used only when payment succeeds.
- A guest sees points only on their own personal queue page. The kiosk, staff and public screens never show points.
- No SMS is sent anywhere. Phone numbers are masked on admin screens and never put in QR URLs.
- Demo-grade: one account per phone number and no phone verification, so anyone who knows a number could register with it. Real use would need verification.

## Seed data that ships

Ten days of generated past orders (798 finished dishes with a hidden "true" cooking-time pattern), 32 ingredients with stock and supplier prices, a recipe per dish (29 dishes), 41 loyalty members with points history and some redemptions, a floor plan with three zones, and a live evening with guests in the queue. *Reset demo data* brings it all back. All of it is synthetic (`src/lib/seed.js`).

## Design background (from the original admin plan)

The admin area was planned after looking at how established restaurant back offices are organised, mainly Odoo Point of Sale - Restaurant (https://www.odoo.com/app/point-of-sale-restaurant), and at how restaurant platforms such as Toast link recipes to inventory. The original plan states that nothing was copied and the ideas were reduced to what a single-restaurant demo needs.

| Idea seen in similar apps | Where it is in DineFlow |
|---|---|
| Floor plan editor with tables grouped into floors/zones | Admin, Floor plan. Staff see the same plan with live table status. |
| Kitchen display with per-station tickets and preparation times | Kitchen screen; admin sets chefs per station. |
| Products and recipes linked to stock | Menu recipes and Inventory; a paid order takes the ingredients out. |
| Sold-out handling | "Sold out" / "Only N left" on the customer menu; cannot be ordered. |
| Plate cost and margin per dish | Shown live in the dish form. |
| Purchases, waste and stock counts with a movement history | Inventory: *Receive*, *Waste*, *Count* (variance logged), stock-movement log. |
| Loyalty programmes with points, rewards and tiers | Admin, Loyalty. |
| Reports: sales, product mix, stock value | Analytics plus Inventory stock value and days-of-stock-left. |

Not built, on purpose (out of scope for a course demo): real payment terminals, supplier purchase orders, multi-branch, staff rotas and payroll, tax filing, printing to kitchen printers.

Build order that was followed: (1) shared logic with tests: inventory, ML, loyalty, floor-plan validation (`src/lib`); (2) server rules: admin-only actions, redaction, private loyalty lookup; (3) admin screens, then customer changes (sold out, rewards, loyalty card); (4) tests at three levels (logic, API, real browsers on several devices), then documentation.

Ideas for later: supplier purchase orders and auto-reorder, per-day specials, happy-hour pricing, table merge/split, reservation slots on the floor plan, tip handling, a printed kitchen ticket, and replacing the JSON file with a hosted database (a Supabase/Postgres schema exists in [`db/DATABASE_SCHEMA.sql`](../db/DATABASE_SCHEMA.sql); see [ADR 0001](adr/0001-json-file-store-instead-of-database.md)).
