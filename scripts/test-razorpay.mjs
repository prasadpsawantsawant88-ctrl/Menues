// Razorpay test mode, checked against a stand-in for Razorpay on this computer. No internet, no real keys.
// Run: npm run test:razorpay
import { spawn } from 'node:child_process'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRazorpay } from '../server/razorpay.mjs'

const PORT = 5189, RZP_PORT = 5188, HOOK_PORT = 5187
const KEY = 'rzp_test_standin0001', SECRET = 'stand-in-secret'
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'menues-rzp-'))
const BASE = `http://127.0.0.1:${PORT}`
let passed = 0, failed = 0
const ok = (n, c, d = '') => { c ? passed++ : failed++; console.log(c ? '  ✓' : '  ✗', n, c ? '' : d) }
const body = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b ? JSON.parse(b) : {})) })

// The stand-in: orders, payments, capture and refund, with the same addresses and status words as Razorpay.
const rzpOrders = [], payments = new Map(), refunds = []
let badAuth = 0, down = false
const rzp = http.createServer(async (req, res) => {
  const b = await body(req), [, kind, id, what] = req.url.split('/')
  const send = (s, d) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)) }
  if (down) return send(502, {})
  if (req.headers.authorization !== 'Basic ' + Buffer.from(`${KEY}:${SECRET}`).toString('base64')) { badAuth++; return send(401, { error: { code: 'BAD_REQUEST_ERROR' } }) }
  if (kind === 'orders' && req.method === 'POST') { const o = { id: `order_T${rzpOrders.length + 1}xxxxx`, ...b }; rzpOrders.push(o); return send(200, o) }
  if (kind === 'orders' && what === 'payments') return send(200, { items: [...payments.values()].filter((p) => p.order_id === id) })
  const p = payments.get(id)
  if (!p) return send(400, { error: { code: 'BAD_REQUEST_ERROR' } })
  if (what === 'capture') p.status = 'captured'
  if (what === 'refund') { p.status = 'refunded'; refunds.push(id) }
  send(200, p)
}).listen(RZP_PORT, '127.0.0.1')
let n = 0
const guestPays = (orderId, amount, extra = {}) => { const p = { id: `pay_T${++n}xxxxx`, order_id: orderId, amount, currency: 'INR', status: 'captured', ...extra }; payments.set(p.id, p); return p }
const sign = (orderId, paymentId) => crypto.createHmac('sha256', SECRET).update(`${orderId}|${paymentId}`).digest('hex')

const alerts = []
const hook = http.createServer(async (req, res) => { alerts.push(await body(req)); res.end('ok') }).listen(HOOK_PORT, '127.0.0.1')

const run = (extra) => spawn('node', ['server/server.mjs'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, ALERT_WEBHOOK_URL: `http://127.0.0.1:${HOOK_PORT}/`, RAZORPAY_TEST_BASE: `http://127.0.0.1:${RZP_PORT}`, RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] })
let proc
const start = (extra) => { proc = run(extra); proc.stderr.resume(); return new Promise((r) => proc.stdout.on('data', (d) => String(d).includes('running') && r())) }
const stop = () => new Promise((r) => { proc.once('exit', r); proc.kill('SIGTERM') })
const post = async (url, data, cookie) => { const r = await fetch(BASE + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(data) }); return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], ...(await r.json()) } }
const act = (name, args, cookie) => post('/api/act', { name, args }, cookie)
const pay = (step, args) => post(`/api/razorpay/${step}`, args)
const state = async () => (await fetch(BASE + '/api/state')).json()
const order = async (id) => (await state()).orders.find((o) => o.id === id)
const settle = () => new Promise((r) => setTimeout(r, 200))

console.log('\nKeys')
const refuses = (o) => { try { createRazorpay(o); return false } catch { return true } }
ok('no keys → off', createRazorpay({}).enabled === false)
ok('a live key is refused', refuses({ keyId: 'rzp_live_abc', keySecret: 'x' }))
ok('half a key pair is refused', refuses({ keyId: KEY }) && refuses({ keySecret: 'x' }))
{
  const p = run({ RAZORPAY_KEY_ID: 'rzp_live_abc', RAZORPAY_KEY_SECRET: 'top-secret-value' })
  let err = ''; p.stderr.on('data', (d) => (err += d))
  const timer = setTimeout(() => p.kill('SIGTERM'), 4000)
  const code = await new Promise((r) => p.on('exit', r)); clearTimeout(timer)
  ok('the server will not start with a live key, and does not print the secret', code !== 0 && err.includes('rzp_test_') && !err.includes('top-secret-value'))
}
await start({})
ok('without keys the app offers only the simulated payment', (await (await fetch(BASE + '/api/config')).json()).razorpay === false && (await pay('start', {})).status === 404)
await stop()

await start({ RAZORPAY_KEY_ID: KEY, RAZORPAY_KEY_SECRET: SECRET })
const cfg = await (await fetch(BASE + '/api/config')).json()
ok('with test keys the app offers Razorpay and never shows the secret', cfg.razorpay === true && !JSON.stringify(cfg).includes(SECRET))

const guest = async (phone) => { const j = await act('joinQueue', { phone, partySize: 2, name: 'Guest' }); return { entryId: j.entry.id, session: j.entry.sessionToken } }
const g = await guest('9811100001'), other = await guest('9811100002')
const menu = (await state()).menu.filter((m) => m.available !== false)
let req = 0
const newOrder = async (who, dish = menu[0].id) => (await act('createOrder', { type: 'preorder', ...who, clientRequestId: `c${++req}`, items: [{ menuItemId: dish, qty: 1 }] })).order

console.log('\nA good payment')
const o1 = await newOrder(g)
const s1 = await pay('start', { orderId: o1.id, session: g.session, amount: 1 })
ok('the server sets the amount, in paise', s1.ok && rzpOrders[0].amount === o1.total * 100 && rzpOrders[0].currency === 'INR' && s1.amount === o1.total * 100, JSON.stringify(s1))
ok('pressing the button twice uses one Razorpay order', (await pay('start', { orderId: o1.id, session: g.session })).razorpayOrderId === s1.razorpayOrderId && rzpOrders.length === 1)
ok('another guest cannot start or confirm it', (await pay('start', { orderId: o1.id, session: other.session })).status === 403 && (await pay('confirm', { orderId: o1.id, session: other.session })).status === 403)
const p1 = guestPays(s1.razorpayOrderId, s1.amount)
const c1 = { orderId: o1.id, session: g.session, paymentId: p1.id, signature: sign(s1.razorpayOrderId, p1.id) }
ok('a wrong signature is refused', !(await pay('confirm', { ...c1, signature: '0'.repeat(64) })).ok && !(await pay('confirm', { ...c1, signature: undefined })).ok && (await order(o1.id)).paymentStatus === 'pending')
const both = await Promise.all([pay('confirm', c1), pay('confirm', c1)])
const paid1 = await order(o1.id)
ok('the right signature marks it paid, once', both.every((r) => r.ok) && paid1.paymentStatus === 'paid' && paid1.paymentMode === 'razorpay_test' && (await state()).tasks.filter((t) => t.orderId === o1.id).length === 1 && refunds.length === 0, JSON.stringify(both))
ok('the public view does not show the Razorpay order', !('razorpayOrderId' in paid1))

console.log('\nCheating and mix-ups')
const o2 = await newOrder(g), s2 = await pay('start', { orderId: o2.id, session: g.session })
ok('a payment from another order cannot be reused', !(await pay('confirm', { ...c1, orderId: o2.id })).ok && (await order(o2.id)).paymentStatus === 'pending')
const small = guestPays(s2.razorpayOrderId, 100)
ok('a smaller amount is refused and returned', !(await pay('confirm', { orderId: o2.id, session: g.session, paymentId: small.id, signature: sign(s2.razorpayOrderId, small.id) })).ok && refunds.includes(small.id) && (await order(o2.id)).paymentStatus === 'pending')
const unpaid = guestPays(s2.razorpayOrderId, s2.amount, { status: 'created' })
ok('a signed but unpaid payment is refused', !(await pay('confirm', { orderId: o2.id, session: g.session, paymentId: unpaid.id, signature: sign(s2.razorpayOrderId, unpaid.id) })).ok)
ok('the ordinary pay action cannot claim to be Razorpay', (await act('payOrder', { orderId: (await newOrder(g)).id, session: g.session, mode: 'razorpay_test' })).order.paymentMode === 'demo')

console.log('\nDeclined payments')
await settle(); alerts.length = 0
ok('a made-up failure is not believed', !(await pay('failed', { orderId: o2.id, session: g.session, paymentId: unpaid.id })).ok && !(await pay('failed', { orderId: o2.id, session: g.session, paymentId: '../orders' })).ok)
const declined = guestPays(s2.razorpayOrderId, s2.amount, { status: 'failed' })
await pay('failed', { orderId: o2.id, session: g.session, paymentId: declined.id })
await pay('failed', { orderId: o2.id, session: g.session, paymentId: declined.id })
await settle()
const fails = alerts.filter((a) => a.event === 'payment_failed')
ok('a real decline alerts the team once', fails.length === 1 && fails[0].order === o2.orderNo && fails[0].amount === o2.total, JSON.stringify(alerts))

console.log('\nLost connection, Razorpay down, sold out')
const lost = guestPays(s2.razorpayOrderId, s2.amount, { status: 'authorized' })
const again = await pay('start', { orderId: o2.id, session: g.session })
ok('paid but lost the connection → found on the next press, not charged twice', again.paid === true && payments.get(lost.id).status === 'captured' && (await order(o2.id)).paymentStatus === 'paid')
const o4 = await newOrder(g)
down = true
const offline = await pay('start', { orderId: o4.id, session: g.session })
down = false
ok('Razorpay down → a clear message, and the simulated payment still works', !offline.ok && /Razorpay/.test(offline.error) && (await act('payOrder', { orderId: o4.id, session: g.session, outcome: 'success' })).ok)
const dish = menu[1].id, o5 = await newOrder(g, dish), s5 = await pay('start', { orderId: o5.id, session: g.session })
const admin = (await post('/api/login', { username: 'admin', pin: '9999' })).cookie
await act('setAvailability', { id: dish, available: false }, admin)
const p5 = guestPays(s5.razorpayOrderId, s5.amount)
const r5 = await pay('confirm', { orderId: o5.id, session: g.session, paymentId: p5.id, signature: sign(s5.razorpayOrderId, p5.id) })
ok('a dish sold out while paying → the payment is returned', !r5.ok && /returned/.test(r5.error) && refunds.includes(p5.id) && (await order(o5.id)).paymentStatus === 'pending', JSON.stringify(r5))
const o6 = await newOrder(g), s6 = await pay('start', { orderId: o6.id, session: g.session })
await act('payOrder', { orderId: o6.id, session: g.session, outcome: 'success' })
const p6 = guestPays(s6.razorpayOrderId, s6.amount)
const r6 = await pay('confirm', { orderId: o6.id, session: g.session, paymentId: p6.id, signature: sign(s6.razorpayOrderId, p6.id) })
ok('paid both ways → the Razorpay payment is returned', !r6.ok && refunds.includes(p6.id))
ok('every call used the test keys', badAuth === 0)

await stop(); hook.close(); rzp.close(); rzp.closeAllConnections?.(); hook.closeAllConnections?.()
fs.rmSync(DATA, { recursive: true, force: true })
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
