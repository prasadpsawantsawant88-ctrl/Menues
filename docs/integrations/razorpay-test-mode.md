# Razorpay in test mode

Guests can pay on Razorpay's own payment window. **No real money moves:** the server refuses to start with any key that is not a test key (`rzp_test_…`). The simulated Pay button stays as a backup.

## Switch it on

1. In the Razorpay Dashboard, switch to **Test Mode** and generate a test key.
2. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` on the server (`.env` locally, the Environment page on Render) and restart. Without them, the app shows only the simulated payment.

Pay with [Razorpay's test details](https://razorpay.com/docs/payments/payments/test-card-details/), never a real card.

## What happens

1. The server creates an order at Razorpay for the amount due. The browser never sets the amount.
2. The guest pays in Razorpay's window. Card details go to Razorpay, not to Menues.
3. The server checks Razorpay's signature, then asks Razorpay whether that payment was captured, for this order, in rupees. Only then is the order marked paid and sent to the kitchen.
4. A declined payment is checked with Razorpay too, then sends the `payment_failed` alert once.

If the order cannot be completed after the money was taken (a dish just sold out, or it was already paid another way), the server asks Razorpay to refund the test payment. If the guest pays but loses the connection, pressing **Pay with Razorpay** again finds that payment instead of charging twice.

## Limits

- There is no Razorpay webhook: a guest who pays and never returns to the pay screen leaves the order unpaid until they press the button again.
- Cancelling an order *after* it is paid still only marks a refund in Menues. It does not refund at Razorpay.
