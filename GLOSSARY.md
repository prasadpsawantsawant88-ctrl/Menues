# DineFlow

DineFlow is the product: a queue-to-kitchen platform for one restaurant. This glossary fixes the words used in the code, the screens and the docs. "Menues" is the name of this repository and also the name of the demo restaurant in the seed data; it is not a domain term for anything else.

## Guests and the queue

**Party**:
The group of guests who arrive together, identified by a size and one phone number.
_Avoid_: group (used loosely in the UI), customer (a Customer is the person behind a phone number, see below)

**Customer**:
A person known by their phone number. Created the first time that number joins the queue; the key for loyalty.
_Avoid_: user, account, client

**Queue entry**:
One party's place in the queue, from joining until it ends. It carries a token, party size, priority, preference and status.
_Avoid_: ticket, booking, reservation (reservations are not implemented)

**Token**:
The short human-readable id of a queue entry (for example `Q024`) shown on the kiosk and the phone. Not a secret.
_Avoid_: ticket number

**Queue status**:
Where an entry is in its life: `waiting`, `called` (a table is held for it), `seated`, `cancelled` (by staff), `abandoned` (the guest left), `no_show` (called but did not arrive in time).

**Personal link**:
The URL in a guest's QR code, `/queue/session/<secret>`. Proves that the holder owns one queue entry; contains no phone number; expires; staff can replace it.
_Avoid_: session (see Seating session), login, account

**Session secret**:
The random value inside a personal link. The code calls it `sessionToken` and `session`.
_Avoid_: token (a Token is the public queue id)

**Priority**:
A staff-set bump that moves an entry ahead of others with the same join order.

**Skip count**:
How many times a later party was seated ahead of this entry. Once it reaches the limit, the entry is protected by the fairness rule.

**Fairness rule**:
The seating policy: queue order, best fit within two spare seats, and protection for entries that have been passed over too often.

**Preference**:
The zone a party would like to sit in (Indoor, Window, Outdoor, or Any).

**Grace period**:
How long a called party has to reach the host stand before it counts as a no-show.

**Walk-in**:
A party seated directly on a free table without queueing.

**Kiosk**:
The entrance screen where guests register and receive a token and QR code.

## Tables and seating

**Table**:
A physical table with a capacity, zone and status: `available`, `reserved` (held), `occupied`, `cleaning`, `blocked`.

**Table hold**:
A free table set aside for a called queue entry until it is seated or released. Shown as table status `reserved`.
_Avoid_: reservation (a reservation is a future booking, which does not exist)

**Seating session**:
The period a party occupies a table, from seating to guests leaving. Orders placed during it are linked to the table.
_Avoid_: session alone (ambiguous with Personal link)

**Expected seating time**:
The system's forecast of when an entry will be seated, produced by simulating the queue against when tables free up. Staff can set a manual seating time.

**Wait estimate**:
The forecast wait, in minutes, with a confidence of high, medium or low.

**Floor plan**:
The editable layout of tables, zones and fixed items, drawn on a canvas.

## Orders and kitchen

**Order**:
What a guest buys in one checkout: one or more order items, with GST, an optional loyalty reward discount and a payment. Two kinds: a **pre-order** (placed from a queue entry, paid before seating) and a **table order** (placed from a table QR once seated).
_Avoid_: ticket, bill

**Order item**:
One dish line of an order, with quantity, chosen options and notes.

**Task**:
The kitchen's unit of work for one order item: a dish to be cooked at a station. Status: `scheduled`, `received`, `preparing`, `ready`, `served`, `cancelled`.
_Avoid_: ticket, job

**Scheduled task**:
A pre-order task waiting for its start time. Nothing is cooked early.

**Station**:
A part of the kitchen (Grill, Curry, Bread, Beverage) with a number of chefs.

**Lane**:
One chef's timeline within a station; a station has as many lanes as chefs.

**Slot**:
A free interval on a lane found for a task, with a start time and a lane.

**Kitchen plan**:
The computed layout of all active tasks over the stations' lanes, used for estimates and to place pre-order dishes.

**Pre-order schedule**:
For one pre-order, the start time of each task chosen so every dish is ready at the expected seating time.

**Override**:
A kitchen action (starting a scheduled dish early, adding time) after which the scheduler no longer moves that task.

**Rush**:
Kitchen priority that puts a task ahead of normal ones.

**Standard time**:
The configured preparation time of a dish, scaled by portions and complexity.

**Learned time**:
The preparation time predicted by the prep-time model from past finished dishes.

**Prep-time model**:
The learned predictor of cooking minutes per dish. Applies only when enough finished dishes exist and admin has not switched it off.

**Complexity**:
A 1 to 5 rating of a dish; more complex dishes take longer per extra portion.

## Menu and stock

**Recipe**:
The raw materials, and the quantity of each, used by one portion of a dish.

**Ingredient**:
A raw material with unit, stock level, reorder level, unit cost and supplier.

**Portions left**:
How many portions of a dish current stock allows: the smallest stock-to-quantity ratio across its ingredients.

**Sold out**:
A dish whose portions left is zero, or that kitchen reported unavailable. It cannot be ordered.

**Stock movement**:
A logged change in stock: sale, cancellation, delivery, waste, count correction.

## Loyalty

**Loyalty account**:
Points, tier and visit history tied to a customer's phone number.

**Tier**:
A level (Silver, Gold, Platinum) based on lifetime points that multiplies points earned.

**Reward**:
A points-priced discount a guest can choose at checkout of a pre-order.

## Roles and access

**Role**:
What a signed-in person may do: `staff` (host stand), `kitchen`, `admin`. Anyone not signed in is the public (guests and the kiosk).

**Redaction**:
Removing fields from the shared state according to role before a screen receives it.

**Kiosk PIN**:
The PIN staff enter to leave the kiosk screen. Separate from the role PINs.

## Operating modes

**Demo mode**:
Running with no accounts, no keys, no SMS, simulated payments and generated history.

**Server mode / Local mode**:
Server mode: one shared state on the DineFlow server, every screen a live view. Local mode: no server; state lives in one browser.

**Public base URL**:
The address written into QR codes. Never `localhost`. Chosen from admin setting, tunnel address, environment, or the laptop's network address.

**Tunnel**:
A temporary public https address (Cloudflare quick tunnel) that lets any phone open the QR links.

**Alert**:
An outbound notice to the optional Power Automate webhook.
