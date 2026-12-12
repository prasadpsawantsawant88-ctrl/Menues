import { useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Modal, Notice } from './ui.jsx'
import { useStore } from '../lib/store.jsx'
import { fmtMoney } from '../lib/util.js'

const CHECKOUT = 'https://checkout.razorpay.com/v1/checkout.js'
let checkoutLoading = null

// Razorpay's own payment window, loaded only when someone chooses it.
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve()
  checkoutLoading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = CHECKOUT
    s.onload = resolve
    s.onerror = () => { checkoutLoading = null; s.remove(); reject(new Error('Could not open Razorpay. Check your connection, or use the simulated payment.')) }
    document.head.appendChild(s)
  })
  return checkoutLoading
}

// Two ways to pay, and neither moves real money:
//  - Razorpay in test mode, when the server has test keys. Razorpay shows its own window; our server checks the result.
//  - A simulated payment, always there as the backup: press Pay, the payment succeeds, the order is saved as paid in the
// shared database and every screen (kitchen, staff, admin) updates.
export default function PaymentModal({ orderId, onClose, onPaid }) {
  const { state, act, razorpay, config } = useStore()
  const order = state.orders.find((o) => o.id === orderId)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const key = useRef(`pay-${orderId}`) // same key on a double tap: the order can only be paid once

  if (!order) return null
  const items = state.orderItems.filter((i) => i.orderId === order.id)

  const pay = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const r = await act('payOrder', { orderId: order.id, mode: 'demo', outcome: 'success', idempotencyKey: key.current })
    if (!r.ok) {
      setBusy(false)
      return setError(r.error)
    }
    finish()
  }

  const finish = () => {
    setDone(true)
    setTimeout(() => onPaid(order.id), 1400) // show the success message, then go to the next page
  }

  const payWithRazorpay = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const stop = (message) => { setBusy(false); setError(message) }
    try {
      const r = await razorpay('start', { orderId: order.id })
      if (!r.ok) return stop(r.error)
      if (r.paid) return finish() // an earlier payment had already gone through
      await loadCheckout()
      let answered = false
      const checkout = new window.Razorpay({
        key: r.keyId,
        order_id: r.razorpayOrderId,
        amount: r.amount,
        currency: r.currency,
        name: r.name,
        description: r.description,
        theme: { color: '#0d9488' },
        handler: async (res) => {
          answered = true
          const c = await razorpay('confirm', { orderId: order.id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature })
          if (c.ok) finish()
          else stop(c.error)
        },
        modal: { ondismiss: () => { if (!answered) stop('Payment window closed. If you had already paid, press Pay with Razorpay again and we will find it.') } },
      })
      checkout.on('payment.failed', (res) => {
        const paymentId = res?.error?.metadata?.payment_id
        if (paymentId) razorpay('failed', { orderId: order.id, paymentId }) // tells the restaurant; the window stays open to try again
      })
      checkout.open()
    } catch (e) {
      stop(e.message || 'Could not open Razorpay.')
    }
  }

  // Demo only (Admin → "demo shortcuts"): record a declined test payment, so the class can watch the
  // payment-failed alert reach the team. Its own key each time, so the real Pay button still works afterwards.
  const simulateFailure = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const r = await act('payOrder', { orderId: order.id, mode: 'demo', outcome: 'fail', idempotencyKey: `fail-${order.id}-${Date.now()}` })
    setBusy(false)
    setError(r.ok ? 'Test payment declined (simulated). No money was taken. Press Pay to try again.' : r.error)
  }

  if (done) {
    return (
      <Modal title="Payment" onClose={() => {}}>
        <div className="py-6 text-center">
          <CheckCircle2 className="mx-auto text-emerald-500" size={64} />
          <div className="mt-3 text-2xl font-extrabold">Payment successful</div>
          <div className="mt-1 text-sm text-slate-600">{fmtMoney(order.total)} for order {order.orderNo}. Your order is now with the kitchen.</div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title={`Pay for order ${order.orderNo}`} onClose={busy ? () => {} : onClose}>
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          {items.map((i) => (
            <div key={i.id} className="flex justify-between py-0.5">
              <span>{i.qty} × {i.name}</span>
              <span>{fmtMoney(i.unitPrice * i.qty)}</span>
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-slate-600"><span>Subtotal</span><span>{fmtMoney(order.subtotal)}</span></div>
          <div className="flex justify-between text-slate-600"><span>GST ({state.settings.gstPercent}%)</span><span>{fmtMoney(order.tax)}</span></div>
          <div className="mt-1 flex justify-between text-base font-extrabold"><span>Total</span><span>{fmtMoney(order.total)}</span></div>
        </div>
        <Notice tone="info">{config?.razorpay ? 'Test mode: no real money moves. Never type a real card number; use Razorpay’s test details.' : 'Demo payment: no real money moves and no card details are needed.'}</Notice>
        {error && <Notice tone="bad">{error}</Notice>}
        {config?.razorpay && (
          <button className="btn-primary w-full !py-3 text-base" disabled={busy} onClick={payWithRazorpay}>{busy ? 'Processing…' : `Pay ${fmtMoney(order.total)} with Razorpay (test)`}</button>
        )}
        <button className={`${config?.razorpay ? 'btn-ghost' : 'btn-primary'} w-full !py-3 text-base`} disabled={busy} onClick={pay}>{config?.razorpay ? 'Simulated payment (backup)' : busy ? 'Processing…' : `Pay ${fmtMoney(order.total)}`}</button>
        {state.settings.demoShortcuts && (
          <button type="button" className="w-full text-center text-sm text-slate-500 underline" disabled={busy} onClick={simulateFailure}>Simulate a failed payment (demo)</button>
        )}
      </div>
    </Modal>
  )
}
