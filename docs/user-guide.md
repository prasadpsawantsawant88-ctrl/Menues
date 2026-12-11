# User guide

How each person uses DineFlow. Default sign-in PINs below are the demo defaults from `.env.example`; change them for anything beyond a classroom demo (see [configuration](configuration.md)).

| Who | Where | Sign-in |
|---|---|---|
| Customer | the kiosk, or `/join-queue`, then their personal QR link | none |
| Host / staff | `/staff` | `staff` / `1111` |
| Kitchen | `/kitchen` | `kitchen` / `2222` |
| Admin / owner | `/admin` | `admin` / `9999` (see the [admin guide](admin-guide.md)) |
| Kiosk | `/kiosk` | none; staff exit with the kiosk PIN (default `1234`) |

## Customer

Register at the kiosk (or `/join-queue`) and scan the QR code with the phone camera. The phone shows your token, the groups ahead of you, the estimated wait and in-app updates (there is no SMS). While waiting you can browse the menu and pre-order: dishes are timed to be ready when you sit down. When "Your table is ready" appears, tap *I'm on my way* and go to the host stand. Once seated you can keep ordering from the same page, or from the table QR.

If the personal link has expired or was lost, ask the host for a new QR (staff: customer row, **New QR**).

## Host / staff

At `/staff` you see the live queue and the tables.

- *Add customer* shows a QR for walk-ups.
- *Allocate table*: the suggested best fit, with a fairness rule so no group is passed over indefinitely.
- *Mark seated*, *Remind*, *+2 min* (extends the grace period), *Release table* (puts the group back in the queue, keeping its place).
- *Edit*: party size, expected seating time, priority.
- *New QR*: replaces a lost personal link; the old link stops working.
- *Guests left* then *Mark clean* returns a table to service.

## Kitchen

At `/kitchen`, cards are grouped per station (or per order). Buttons: *Start*, *Mark ready*, *Served*, *+5 min*, *Rush*, *Out of stock* (cancels and refunds the dish and hides it from the menu). Scheduled pre-order dishes show their start time and the guest's expected seating time; nothing is cooked early.

## Kiosk

The kiosk is a normal web page at `/kiosk` (its own entry, `kiosk.html`). Put a phone or tablet at the entrance and open it in the browser. Nothing to install.

1. Start DineFlow on the laptop and note the **PHONE KIOSK** address, e.g. `http://192.168.1.20:5173/kiosk` (see the [README quick start](../README.md#quick-start)).
2. Connect the phone to the same Wi-Fi and open that address in Chrome or Safari.
3. Optional: browser menu, **Add to Home Screen**, for a one-tap shortcut.

**How it saves data.** When a customer enters their number and details and taps **Get my token & QR code**, the kiosk sends the registration to the server, which writes it to the database (`data/demo-db.json`) at once. Staff, kitchen, admin and the customer's phone update live from the same data.

**Make the QR open from any phone.** By default the QR holds the laptop's Wi-Fi address, so the customer's phone must be on the same Wi-Fi. To let any phone (mobile data included) open it, start with `START_ONLINE` instead of `START_DEMO`. It creates a free Cloudflare tunnel, prints `PUBLIC KIOSK: https://….trycloudflare.com/kiosk`, and every QR code then opens that https link. Open the PUBLIC KIOSK address on the kiosk phone, keep the window open, press Ctrl+C to stop. The address changes each time. A permanent address needs a small always-on host or a named Cloudflare tunnel with your own domain; set it as **Public base URL**. Why the tunnel and not a static host: see [ADR 0006](adr/0006-lan-and-cloudflare-tunnel-deployment.md).

**Keep it on the screen.**
- **Expand** (top right) gives full screen where the browser allows it. The kiosk also asks the phone to keep the screen awake and shows "screen may sleep" if the phone refuses. Set the phone's screen timeout to maximum and keep it charging.
- To stop customers leaving the page, use the phone's own feature: **Android App Pinning** (Settings, Security, App pinning, then pin the browser from Recents) or **iPhone Guided Access** (Settings, Accessibility, Guided Access, triple-click the side button). DineFlow does not bypass OS restrictions.

**Staff exit.** Tap the restaurant logo 5 times quickly and enter the kiosk PIN (default `1234`; change it in Admin, Kitchen & settings).

**Without a second phone.** On the kiosk token screen, **Simulate customer scan** and **Copy customer URL** let you play the customer in another browser window.

**If something fails**

| Symptom | Fix |
|---|---|
| Amber "Reconnecting…" bar | Wi-Fi dropped or laptop asleep. Registration pauses and resumes by itself. |
| Page does not open on the phone | Same Wi-Fi? Allow Node through the firewall (Private networks). Guest Wi-Fi often blocks phone-to-laptop traffic; use a phone hotspot for the laptop instead. |
| QR opens the wrong address | Admin, Kitchen & settings, Public base URL (or `PUBLIC_BASE_URL` in `.env`). |
| Customer's link expired | Staff, customer row, **New QR**. |

## The two QR codes

| QR | Opens | Purpose |
|---|---|---|
| **Personal queue QR** (shown on the kiosk after registration) | `/queue/session/<random secret>` | Links one customer's phone to their token: live position, wait estimate, notices, menu, pre-order, payment, order tracking. Contains no phone number; 192-bit random secret; expires (default 6 h); staff can issue a new one. |
| **Table QR** (print from Admin, Tables & QR) | `/table/T05` | Table ordering. Works once a party is seated; a customer's personal session is linked to the table when they are seated. |

QR codes never use `localhost`. The address is chosen in this order: Public base URL set in Admin, the Cloudflare tunnel address (`START_ONLINE`), `PUBLIC_BASE_URL` in `.env`, the laptop's Wi-Fi address (`resolvedBaseUrl()` in `server/server.mjs`).
