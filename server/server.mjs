// DineFlow local server — no dependencies, Node 20+.
//
//  • Serves the built web app (dist/) to every device on the network.
//  • Holds the ONE shared restaurant state (data/demo-db.json) and runs the same action code
//    the browser uses (src/lib/actions.js), so kiosk, phones, staff and kitchen always agree.
//  • Pushes every change to every open screen with Server-Sent Events (live updates, auto-reconnect).
//  • Role checks (staff / kitchen / admin) with an HttpOnly cookie; customers prove ownership of
//    their queue entry with the secret in their personal link.
//  • Optional: alert webhooks for n8n / Power Automate, and a read-only daily KPI summary for them. Payments are a simulated "Pay" button (no payment provider).
//
// Start: node server/server.mjs      (or use the launcher for your OS in scripts/launchers/, e.g. START_DEMO.bat)

import http from 'node:http'
import { createCloudStore } from './cloud-state.mjs'
import { createAlertSender } from './alerts.mjs'
import { createRazorpay } from './razorpay.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { ACTIONS, housekeeping } from '../src/lib/actions.js'
import { setPrepModel } from '../src/lib/engines.js'
import { createSeedState, DEMO_ACCOUNTS } from '../src/lib/seed.js'
import { dailyKpis, isDateKey, DEFAULT_TIME_ZONE } from '../src/lib/kpis.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// ───────────────────────── configuration (.env + environment) ─────────────────────────

function loadDotEnv() {
  const file = path.join(ROOT, '.env')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (!m || line.trim().startsWith('#')) continue
    if (process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}
loadDotEnv()

const env = process.env
const PORT = Number(env.PORT || 5173)
const HOST = env.HOST || '0.0.0.0'
const DIST = path.join(ROOT, 'dist')
const DATA_DIR = env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(ROOT, 'data')
const DB_FILE = path.join(DATA_DIR, 'demo-db.json')
const PID_FILE = path.join(DATA_DIR, 'dineflow.pid')
const SECRET_FILE = path.join(DATA_DIR, 'admin-secret.txt')
fs.mkdirSync(DATA_DIR, { recursive: true })

const ACCOUNTS = DEMO_ACCOUNTS.map((a) => ({ ...a, pin: env[`${a.role.toUpperCase()}_PIN`] || a.pin }))
const DEMO_LOGINS = ACCOUNTS.every((a, i) => a.pin === DEMO_ACCOUNTS[i].pin)
const PUBLIC_DEPLOYMENT = env.MENUES_PUBLIC_DEPLOYMENT === 'true'
if (PUBLIC_DEPLOYMENT) {
  if (!env.SUPABASE_URL || !(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)) throw new Error('Public deployment requires cloud storage')
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(env.PUBLIC_BASE_URL || '')) throw new Error('Public deployment requires an HTTPS PUBLIC_BASE_URL')
  const pins = ACCOUNTS.map(a => env[`${a.role.toUpperCase()}_PIN`])
  if (pins.some((pin,i) => !pin || pin.length < 8 || pin === DEMO_ACCOUNTS[i].pin) || new Set(pins).size !== pins.length) throw new Error('Public deployment requires distinct staff credentials of at least 8 characters')
}
// Alerts to an automation tool. ALERT_WEBHOOK_URL is the current name; POWER_AUTOMATE_WEBHOOK_URL still works.
const WEBHOOK = env.ALERT_WEBHOOK_URL || env.POWER_AUTOMATE_WEBHOOK_URL || ''
const ALERT_KEY = env.ALERT_WEBHOOK_KEY || '' // sent with every alert, so the receiver can reject forged ones
const INTEGRATION_KEY = env.INTEGRATION_API_KEY || '' // automation tools send this to read the daily KPI summary; unset = endpoint off
for (const [name, value] of [['ALERT_WEBHOOK_KEY', ALERT_KEY], ['INTEGRATION_API_KEY', INTEGRATION_KEY]]) {
  if (value && value.length < 24) throw new Error(`${name} must be at least 24 characters`)
}
if (PUBLIC_DEPLOYMENT && WEBHOOK && !/^https:\/\//i.test(WEBHOOK)) throw new Error('Public deployment requires an HTTPS alert webhook URL')
const TIME_ZONE = env.MENUES_TIME_ZONE || DEFAULT_TIME_ZONE // the restaurant's calendar day for the daily KPI summary
try { new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE }) } catch { throw new Error(`MENUES_TIME_ZONE is not a valid time zone: ${TIME_ZONE}`) }
// Paying one order in several goes (split / partial payments) is unfinished: off unless explicitly enabled.
const SPLIT_PAYMENTS = env.MENUES_SPLIT_PAYMENTS === 'true'
// Razorpay test mode: off unless both test keys are set. The address can be changed only for tests on this computer.
const RAZORPAY_BASE = /^http:\/\/127\.0\.0\.1:\d+$/.test(env.RAZORPAY_TEST_BASE || '') && !PUBLIC_DEPLOYMENT ? env.RAZORPAY_TEST_BASE : undefined
const razorpay = createRazorpay({ keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, baseUrl: RAZORPAY_BASE })

// Local-only secret for reset/stop scripts. Never sent to a browser.
if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(24).toString('hex'), { mode: 0o600 })
const ADMIN_SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim()

function lanUrls() {
  const out = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${PORT}`)
    }
  }
  // Prefer home/office private ranges over virtual adapters.
  const rank = (u) => (/\/\/192\.168\./.test(u) ? 0 : /\/\/10\./.test(u) ? 1 : /\/\/172\.(1[6-9]|2\d|3[01])\./.test(u) ? 2 : 3)
  return out.sort((a, b) => rank(a) - rank(b))
}

// ───────────────────────── state + persistence ─────────────────────────

const cloudStore = createCloudStore(env)
let state = cloudStore ? await cloudStore.load() : loadOrSeed()
if (!state) {
  state = createSeedState(Date.now(), '')
  await cloudStore.save(state)
}
if (cloudStore && (!state.meta || !state.ingredients || !state.layout)) throw new Error('Invalid cloud restaurant snapshot')
setPrepModel(state.settings.useAiTimings === false ? null : state.ml || null)
function loadOrSeed() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    // A database from before inventory, loyalty and the floor-plan editor is replaced by fresh demo data.
    if (parsed?.meta?.version === 1 && parsed.ingredients && parsed.layout) return parsed
  } catch { /* first start or unreadable file: seed fresh data */ }
  const fresh = createSeedState(Date.now(), '')
  fs.writeFileSync(DB_FILE, JSON.stringify(fresh))
  return fresh
}

let persistTimer = null
function persistSoon() {
  clearTimeout(persistTimer)
  persistTimer = setTimeout(persistNow, 400)
}
function persistNow() {
  try {
    const tmp = DB_FILE + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(state))
    fs.renameSync(tmp, DB_FILE) // atomic: a crash never leaves a half-written database
  } catch (e) {
    console.error('Could not save data:', e.message)
  }
}

let mutationTail = Promise.resolve()
function serializeMutation(fn) {
  const work = mutationTail.then(fn)
  mutationTail = work.catch(() => {})
  return work
}

// Every state change goes through here: run the action on a copy (copy-on-write), so an action that throws
// leaves the live state untouched; then run housekeeping, bump the revision and push to all screens.
// The revision (meta.rev) is what lets browsers ignore out-of-order updates.
function commit(fn) {
  return serializeMutation(async () => {
  const draft = structuredClone(state)
  const now = Date.now()
  const result = fn(draft, now) // throws on invalid input → nothing changes
  housekeeping(draft, now)
  draft.meta.rev = (state.meta.rev || 0) + 1
  if (cloudStore) await cloudStore.save(draft)
  state = draft
  afterChange()
  return result
  })
}

function afterChange() {
  if (!cloudStore) persistSoon()
  broadcast()
  checkAlerts(state)
}

// Time moves on: expire no-shows, finish cleaning, start scheduled dishes, re-plan.
setInterval(() => {
  serializeMutation(async () => {
  const probe = structuredClone(state)
  if (housekeeping(probe, Date.now())) {
    probe.meta.rev = (state.meta.rev || 0) + 1
    if (cloudStore) await cloudStore.save(probe)
    state = probe
    afterChange()
  } else checkAlerts(state)
  }).catch(e => console.error('Housekeeping failed:', e.message))
}, 5000)

// ───────────────────────── who sees what ─────────────────────────

function view(role) {
  if (role === 'admin') return state
  const liveOrders = state.orders.filter((o) => !o.history)
  const liveIds = new Set(liveOrders.map((o) => o.id))
  const base = {
    ...state,
    queue: state.queue.filter((q) => !q.history),
    orders: liveOrders,
    orderItems: state.orderItems.filter((i) => liveIds.has(i.orderId)),
    sessions: state.sessions.filter((s) => s.status === 'active'),
  }
  const { kioskPin, ...settings } = state.settings // only the admin ever receives the kiosk PIN
  // Stock levels, supplier prices, recipes and loyalty balances are for the admin only. Dishes keep "portionsLeft" so sold-out shows.
  const { ingredients, stockLog, loyaltyLog, ...rest0 } = base
  const slim = { ...rest0, menu: base.menu.map(({ recipe, ...m }) => m), orderItems: base.orderItems.map(({ recipeSnapshot, ...item }) => item) }
  if (role === 'staff') return { ...slim, settings, customers: [] } // staff see phones (masked on screen) and personal links
  // kitchen and the public never receive phone numbers, personal-link secrets or payment records
  return {
    ...slim,
    settings,
    customers: [],
    payments: [],
    reservations: [],
    feedback: [],
    serviceRequests: [],
    waiters: [],
    queue: base.queue.map(({ phone, name, customerId, sessionToken, ...rest }) => rest),
    orders: base.orders.map(({ clientRequestId, customerId, razorpayOrderId, razorpayAmount, ...rest }) => rest),
  }
}

const viewCache = {}
function viewJson(role) {
  const rev = state.meta.rev
  const hit = viewCache[role]
  if (hit && hit.rev === rev) return hit.json
  const json = JSON.stringify(view(role))
  viewCache[role] = { rev, json }
  return json
}

const PUBLIC_ACTIONS = new Set(['joinQueue', 'openSession', 'ackCall', 'cancelEntry', 'createOrder', 'payOrder', 'cancelOrderItem', 'seatWalkIn', 'myLoyalty', 'requestService', 'diningBill', 'submitFeedback'])
const KITCHEN_ACTIONS = new Set(['setTaskStatus', 'delayTask', 'setTaskPriority', 'startTaskNow', 'reportUnavailable'])
const ADMIN_ACTIONS = new Set(['upsertMenuItem', 'deleteMenuItem', 'setAvailability', 'upsertTable', 'deleteTable', 'updateSettings', 'updateStation',
  'upsertIngredient', 'deleteIngredient', 'receiveStock', 'adjustStock', 'setStockCount', 'upsertCategory', 'deleteCategory',
  'saveFloorPlan', 'retrainPrepModel', 'setPrepModelEnabled', 'adjustPoints', 'saveLoyaltyConfig'])

// Constant-time comparison for PINs and secrets. timingSafeEqual needs equal-length buffers, hence the length check.
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

function ownsEntry(entry, secret, now) {
  return !!(entry && entry.sessionToken && typeof secret === 'string' && safeEqual(entry.sessionToken, secret) && (!entry.sessionExpiresAt || entry.sessionExpiresAt > now))
}

// Returns null when allowed, or { status, error }.
function authorize(role, name, args) {
  const now = Date.now()
  if (role === 'admin') return null
  if (role === 'staff') return ADMIN_ACTIONS.has(name) ? { status: 403, error: 'Admin only' } : null
  if (role === 'kitchen') return KITCHEN_ACTIONS.has(name) ? null : { status: 403, error: 'The kitchen account cannot do this' }

  // Everyone else (kiosk, customer phones)
  if (!PUBLIC_ACTIONS.has(name)) return { status: 401, error: 'Please sign in' }
  const needsOwner = (entryId) => {
    const entry = state.queue.find((q) => q.id === entryId)
    return ownsEntry(entry, args.session, now) ? null : { status: 403, error: 'Open your personal link (the QR code from the entrance) to do this' }
  }
  if (name === 'myLoyalty') return state.queue.some((q) => ownsEntry(q, args.session, now)) ? null : { status: 403, error: 'Open your personal link to see your rewards' }
  if (name === 'ackCall' || name === 'cancelEntry') return needsOwner(args.entryId)
  if (name === 'createOrder' && args.type === 'preorder') return needsOwner(args.entryId)
  if (name === 'submitFeedback' || name === 'diningBill' || name === 'requestService' || (PUBLIC_DEPLOYMENT && name === 'createOrder' && args.type !== 'preorder')) {
    const table = state.tables.find(t => t.id === args.tableId)
    const visit = state.sessions.find(s => s.id === table?.sessionId && s.status === 'active')
    return needsOwner(visit?.queueEntryId)
  }
  if (name === 'payOrder' || name === 'cancelOrderItem') {
    const orderId = name === 'payOrder' ? args.orderId : state.orderItems.find((i) => i.id === args.orderItemId)?.orderId
    const order = state.orders.find((o) => o.id === orderId)
    if (order?.type === 'preorder') return needsOwner(order.queueEntryId)
    if (PUBLIC_DEPLOYMENT) {
      const visit = state.sessions.find(s => s.id === order?.sessionId && s.status === 'active')
      return needsOwner(visit?.queueEntryId)
    }
  }
  if (name === 'seatWalkIn' && (PUBLIC_DEPLOYMENT || !state.settings.demoShortcuts)) return { status: 403, error: 'Ask the host to seat you' }
  return null
}

// Customers may only send the fields they are meant to send.
function sanitize(role, name, args) {
  if (role === 'admin' || role === 'staff' || role === 'kitchen') return args
  const { session, ...rest } = args
  if (name === 'joinQueue') return { phone: rest.phone, partySize: rest.partySize, name: rest.name, preference: rest.preference, source: 'self' }
  if (name === 'cancelEntry') return { entryId: rest.entryId, by: 'customer' }
  if (name === 'openSession' || name === 'myLoyalty') return { session }
  return rest
}

function scrubResult(role, name, result) {
  if (role === 'admin' || role === 'staff') return result
  const out = { ...result }
  for (const key of ['entry']) {
    if (out[key]) {
      const { phone, name: n, customerId, ...rest } = out[key]
      if (name !== 'joinQueue') delete rest.sessionToken // only the person who just joined gets their secret back
      out[key] = rest
    }
  }
  return out
}

// ───────────────────────── logins ─────────────────────────

const logins = new Map() // cookie token → { role, username, at }. In memory only: a server restart signs everyone out.
const LOGIN_TTL = 12 * 3600 * 1000

function cookieOf(req, key) {
  const m = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(key + '='))
  try { return m ? decodeURIComponent(m.slice(key.length + 1)) : null } catch { return null }
}
function roleOf(req) {
  const t = cookieOf(req, 'dfauth')
  const l = t && logins.get(t)
  if (!l) return 'public'
  if (Date.now() - l.at > LOGIN_TTL) { logins.delete(t); return 'public' }
  return l.role
}

// The visitor's address, for rate limits. Behind a hosting proxy every connection comes from the proxy itself, so the
// real visitor is the entry the proxy appended to X-Forwarded-For (counting TRUSTED_PROXY_HOPS from the right; entries
// further left were written by the visitor and can be forged). Render sets RENDER=true and appends one entry, so the
// default there is 1. Elsewhere the default is 0: the header is ignored and the connection address is used.
const PROXY_HOPS = Math.max(0, Math.min(5, Number(env.TRUSTED_PROXY_HOPS ?? (env.RENDER ? 1 : 0)) || 0))
function clientIp(req) {
  const direct = req.socket.remoteAddress || 'unknown'
  if (!PROXY_HOPS) return direct
  const chain = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean)
  return chain[chain.length - PROXY_HOPS] || direct
}

// Sliding-window rate limiter keyed by caller (e.g. 'login:<ip>'). Returns true when the caller is over the limit.
const hits = new Map()
function limited(key, max, windowMs) {
  const now = Date.now()
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs)
  list.push(now)
  hits.set(key, list)
  return list.length > max
}
setInterval(() => hits.clear(), 10 * 60 * 1000).unref()

// ───────────────────────── live updates (Server-Sent Events) ─────────────────────────

const clients = new Set()
function broadcast() {
  for (const c of clients) {
    try {
      if (roleOf(c.req) !== c.role) { c.res.end(); clients.delete(c); continue }
      c.res.write(`event: state\ndata: ${viewJson(c.role)}\n\n`)
    } catch { clients.delete(c) }
  }
}
setInterval(() => {
  for (const c of clients) {
    try { if (roleOf(c.req) !== c.role) { c.res.end(); clients.delete(c); continue } c.res.write(': keep-alive\n\n') } catch { clients.delete(c) }
  }
}, 15000).unref()

// ───────────────────────── optional alerts (n8n, Power Automate) ─────────────────────────

const alertMemory = { queueHigh: false, delayed: new Set(), tables: null, noShows: new Set() }
const alerts = createAlertSender({ url: WEBHOOK, key: ALERT_KEY })
// Payloads carry ids such as T04, Q024 or an order number: never phone numbers, names, personal links or PINs.
function sendAlert(event, data) {
  alerts.send(event, { restaurant: state.settings.restaurantName, at: new Date().toISOString(), ...data })
}
function checkAlerts(s) {
  const tableNow = Object.fromEntries(s.tables.map((t) => [t.id, t.status]))
  if (!alertMemory.tables) { alertMemory.tables = tableNow; s.queue.forEach((q) => q.status === 'no_show' && alertMemory.noShows.add(q.id)) } // first run: remember, do not alert
  if (!WEBHOOK) { alertMemory.tables = tableNow; return }
  const waiting = s.queue.filter((q) => q.status === 'waiting').length
  const limit = s.settings.queueAlertThreshold
  if (waiting >= limit && !alertMemory.queueHigh) { alertMemory.queueHigh = true; sendAlert('queue_threshold_exceeded', { waiting, threshold: limit }) }
  if (waiting < limit) alertMemory.queueHigh = false
  const now = Date.now()
  for (const t of s.tasks) {
    if (t.status === 'preparing' && now - t.startedAt > (t.durationMin + 3) * 60000 && !alertMemory.delayed.has(t.id)) {
      alertMemory.delayed.add(t.id)
      sendAlert('kitchen_order_delayed', { trigger: 'overdue', dish: t.itemName, station: t.station, table: t.tableId, minutesLate: Math.round((now - t.startedAt) / 60000 - t.durationMin) })
    }
  }
  for (const t of s.tables) {
    if (t.status === 'available' && alertMemory.tables[t.id] && alertMemory.tables[t.id] !== 'available') sendAlert('table_available', { table: t.id, capacity: t.capacity })
  }
  for (const q of s.queue) {
    if (q.status === 'no_show' && !alertMemory.noShows.has(q.id)) { alertMemory.noShows.add(q.id); if (!q.history) sendAlert('customer_no_show', { token: q.id, partySize: q.partySize, table: q.tableId }) }
  }
  alertMemory.tables = tableNow
}

// ───────────────────────── HTTP helpers ─────────────────────────

function sendJson(res, status, body, headers = {}) {
  const data = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })
  res.end(data)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > 1_000_000) { reject(Object.assign(new Error('Request too large'), { status: 413 })); req.destroy() } else chunks.push(c)
    })
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })) }
    })
    req.on('error', reject)
  })
}

// Public https address from START_ONLINE (Cloudflare tunnel). Kept in memory only, so a dead tunnel
// address never stays in the saved data.
let tunnelUrl = ''

function resolvedBaseUrl() {
  return (PUBLIC_DEPLOYMENT ? env.PUBLIC_BASE_URL : '') || state.settings.publicBaseUrl || tunnelUrl || env.PUBLIC_BASE_URL || lanUrls()[0] || `http://localhost:${PORT}`
}

// ───────────────────────── Razorpay (test mode) ─────────────────────────

const amountDue = (s, order) => order.total - s.payments.filter((p) => p.orderId === order.id && p.status === 'paid').reduce((n, p) => n + p.amount, 0)
const belongsTo = (payment, order) => !!order.razorpayOrderId && payment.order_id === order.razorpayOrderId && payment.currency === 'INR'

// Razorpay has the (test) money. Mark the order paid, or send the money back if that is no longer possible,
// for example because a dish sold out or the order was already paid another way.
async function settleRazorpay(orderId, payment) {
  const order = state.orders.find((o) => o.id === orderId)
  if (!order || !belongsTo(payment, order)) throw new Error('This payment does not belong to this order')
  if (payment.status === 'authorized') payment = await razorpay.capture(payment)
  if (payment.status !== 'captured' || !belongsTo(payment, order)) throw new Error('Razorpay has not confirmed this payment')
  let problem
  try {
    const result = await commit((draft, now) => ACTIONS.payOrder(draft, { orderId, mode: 'razorpay_test', outcome: 'success', idempotencyKey: `rzp:${payment.id}`, providerPaymentId: payment.id, amount: payment.amount / 100 }, now))
    if (result.payment?.providerPaymentId === payment.id) return result
    problem = 'This order was already paid.'
  } catch (e) {
    problem = e.message
  }
  try {
    await razorpay.refund(payment.id)
  } catch {
    console.warn(`Razorpay test payment ${payment.id} for ${orderId} needs a manual refund`)
    throw new Error(`${problem} Your test payment could not be returned automatically. Please show this to the staff: ${payment.id}`)
  }
  throw new Error(`${problem} Your test payment has been returned.`)
}

async function handleRazorpay(step, args) {
  const find = () => state.orders.find((o) => o.id === args.orderId)
  const order = find()
  if (!order) throw new Error('Order not found')

  if (step === 'start') {
    // The guest may have paid and lost the connection before we heard about it: look first, never charge twice.
    if (order.razorpayOrderId && order.paymentStatus !== 'paid') {
      const done = (await razorpay.orderPayments(order.razorpayOrderId)).find((p) => ['captured', 'authorized'].includes(p.status))
      if (done) { await settleRazorpay(order.id, done); return { paid: true } }
    }
    if (find().paymentStatus === 'paid') return { paid: true }
    if (order.status === 'cancelled' || ['refund_initiated', 'refunded'].includes(order.paymentStatus)) throw new Error('This order is closed')
    const amount = amountDue(state, order)
    if (amount < 1) throw new Error('There is nothing to pay on this order')
    let id = order.razorpayAmount === amount ? order.razorpayOrderId : null
    if (!id) {
      const made = await razorpay.createOrder({ amount, receipt: order.id })
      id = await commit((draft) => {
        const o = draft.orders.find((x) => x.id === order.id)
        if (!o || o.paymentStatus === 'paid' || amountDue(draft, o) !== amount) throw new Error('The order changed. Please try again.')
        if (!o.razorpayOrderId || o.razorpayAmount !== amount) { o.razorpayOrderId = made.id; o.razorpayAmount = amount }
        return o.razorpayOrderId // two quick taps share one Razorpay order
      })
    }
    return { keyId: razorpay.keyId, razorpayOrderId: id, amount: amount * 100, currency: 'INR', name: state.settings.restaurantName, description: `Order ${order.orderNo}` }
  }

  if (step === 'confirm') {
    if (!order.razorpayOrderId || !razorpay.validSignature(order.razorpayOrderId, String(args.paymentId || ''), args.signature)) throw new Error('This payment could not be verified')
    await settleRazorpay(order.id, await razorpay.payment(args.paymentId))
    return { paid: true }
  }

  // 'failed': the guest's browser says a payment was declined. Believe it only if Razorpay says so too.
  const payment = await razorpay.payment(args.paymentId)
  if (!belongsTo(payment, order) || payment.status !== 'failed') throw new Error('Razorpay does not show a failed payment')
  const result = await commit((draft, now) => ACTIONS.payOrder(draft, { orderId: order.id, mode: 'razorpay_test', outcome: 'fail', idempotencyKey: `rzp-fail:${payment.id}`, providerPaymentId: payment.id }, now))
  if (!result.duplicate) sendAlert('payment_failed', { order: order.orderNo, amount: order.total })
  return { recorded: true }
}

// ───────────────────────── API ─────────────────────────

async function handleApi(req, res, pathname) {
  const ip = clientIp(req)
  const role = roleOf(req)

  if (req.method === 'GET' && pathname === '/api/health') return sendJson(res, 200, { ok: true, rev: state.meta.rev })

  if (req.method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, {
      mode: 'server',
      publicBaseUrl: resolvedBaseUrl(),
      tunnelUrl,
      lanUrls: lanUrls(),
      powerAutomate: !!WEBHOOK, // kept for older screens
      alerts: !!WEBHOOK,
      razorpay: razorpay.enabled, // test mode only
      demoLogins: DEMO_LOGINS, // the sign-in pages list the demo PINs only while those PINs really work
    })
  }

  if (req.method === 'GET' && pathname === '/api/me') {
    const l = logins.get(cookieOf(req, 'dfauth'))
    return sendJson(res, 200, role === 'public' ? { role: null } : { role, username: l?.username })
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    if (clients.size > 300) return sendJson(res, 503, { error: 'Too many open screens' })
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    res.write(`retry: 2000\nevent: state\ndata: ${viewJson(role)}\n\n`)
    const client = { res, role, req }
    clients.add(client)
    req.on('close', () => clients.delete(client))
    return
  }

  if (req.method === 'GET' && pathname === '/api/state') return sendJson(res, 200, JSON.parse(viewJson(role)))

  // Read-only daily totals for automation tools (the n8n end-of-day summary). Needs INTEGRATION_API_KEY in the
  // X-Menues-Key header; without that setting the endpoint does not exist. Never returns personal data.
  if (req.method === 'GET' && pathname === '/api/integrations/daily-kpis') {
    if (!INTEGRATION_KEY) return sendJson(res, 404, { ok: false, error: 'Not found' })
    if (limited('kpis:' + ip, 30, 60000)) return sendJson(res, 429, { ok: false, error: 'Too many requests. Wait a minute.' })
    const key = req.headers['x-menues-key']
    if (typeof key !== 'string' || !safeEqual(key, INTEGRATION_KEY)) return sendJson(res, 401, { ok: false, error: 'Missing or wrong X-Menues-Key' })
    const date = new URL(req.url, 'http://x').searchParams.get('date')
    if (date && !isDateKey(date)) return sendJson(res, 400, { ok: false, error: 'date must look like 2026-12-11' })
    return sendJson(res, 200, { ok: true, ...dailyKpis(state, { date: date || undefined, timeZone: TIME_ZONE }) })
  }

  if (req.method === 'POST' && pathname === '/api/login') {
    if (limited('login:' + ip, 10, 60000)) return sendJson(res, 429, { ok: false, error: 'Too many attempts. Wait a minute.' })
    const { username, pin } = await readBody(req)
    const account = ACCOUNTS.find((a) => a.username === String(username || '').trim().toLowerCase() && safeEqual(a.pin, String(pin || '')))
    if (!account) return sendJson(res, 401, { ok: false, error: 'Wrong username or PIN' })
    const token = crypto.randomBytes(32).toString('hex')
    logins.set(token, { role: account.role, username: account.username, at: Date.now() })
    const secure = PUBLIC_DEPLOYMENT || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''
    return sendJson(res, 200, { ok: true, role: account.role, username: account.username }, { 'Set-Cookie': `dfauth=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${LOGIN_TTL / 1000}${secure}` })
  }

  if (req.method === 'POST' && pathname === '/api/logout') {
    logins.delete(cookieOf(req, 'dfauth'))
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'dfauth=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' })
  }

  if (req.method === 'POST' && pathname === '/api/kiosk-exit') {
    if (limited('kiosk:' + ip, 8, 60000)) return sendJson(res, 429, { ok: false, error: 'Too many attempts. Wait a minute.' })
    const { pin } = await readBody(req)
    return sendJson(res, 200, { ok: safeEqual(state.settings.kioskPin, String(pin || '')) })
  }

  if (req.method === 'POST' && pathname === '/api/act') {
    if (limited('act:' + ip, 240, 60000)) return sendJson(res, 429, { ok: false, error: 'Too many requests. Please slow down.' })
    const body = await readBody(req)
    const name = body.name
    const args = body.args && typeof body.args === 'object' ? body.args : {}
    if (typeof name !== 'string' || !Object.hasOwn(ACTIONS, name)) return sendJson(res, 400, { ok: false, error: 'Unknown action' })
    if (name === 'joinQueue' && role === 'public' && limited('join:' + ip, 15, 60000)) return sendJson(res, 429, { ok: false, error: 'Too many registrations from this device.' })
    const denied = authorize(role, name, args)
    if (denied) return sendJson(res, denied.status, { ok: false, error: denied.error })
    const safeArgs = sanitize(role, name, { ...args })
    if (name === 'payOrder') {
      safeArgs.mode = 'demo' // simulated payment only
      safeArgs.allowPartial = SPLIT_PAYMENTS // never taken from the caller
    }
    try {
      if (name === 'myLoyalty' || name === 'diningBill') return sendJson(res, 200, { ok: true, rev: state.meta.rev, ...ACTIONS[name](state, safeArgs, Date.now()) }) // read-only: no new revision
      const result = await commit((draft, now) => {
        if (roleOf(req) !== role) throw new Error('Authentication changed; retry the request')
        const deniedNow = authorize(role, name, args)
        if (deniedNow) throw new Error(deniedNow.error)
        return ACTIONS[name](draft, safeArgs, now)
      })
      if (name === 'payOrder' && safeArgs.outcome === 'fail') sendAlert('payment_failed', { order: result.order?.orderNo || safeArgs.orderId, amount: result.order?.total })
      if (name === 'delayTask' && result.task) sendAlert('kitchen_order_delayed', { trigger: 'kitchen_flag', dish: result.task.itemName, station: result.task.station, table: result.task.tableId || null, minutesLate: result.minutes, totalDelayMin: result.task.delayMin })
      return sendJson(res, 200, { ok: true, rev: state.meta.rev, ...scrubResult(role, name, result) })
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message || 'Something went wrong' })
    }
  }

  const step = req.method === 'POST' && /^\/api\/razorpay\/(start|confirm|failed)$/.exec(pathname)?.[1]
  if (step) {
    if (!razorpay.enabled) return sendJson(res, 404, { ok: false, error: 'Razorpay test mode is off' })
    if (limited('rzp:' + ip, 30, 60000)) return sendJson(res, 429, { ok: false, error: 'Too many requests. Please slow down.' })
    const args = await readBody(req)
    const denied = authorize(role, 'payOrder', args) // the same rule as the Pay button: only the guest who owns the order
    if (denied) return sendJson(res, denied.status, { ok: false, error: denied.error })
    try {
      const result = await handleRazorpay(step, args)
      return sendJson(res, 200, { ok: true, rev: state.meta.rev, ...result })
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message || 'Something went wrong' })
    }
  }

  // START_ONLINE tells the server its public https address; QR codes then use it. Local scripts only (secret file).
  if (req.method === 'POST' && pathname === '/api/public-url') {
    const secret = req.headers['x-dineflow-secret']
    if (!secret || !safeEqual(secret, ADMIN_SECRET)) return sendJson(res, 403, { ok: false, error: 'Not allowed' })
    const { url } = await readBody(req)
    if (url && !/^https:\/\/[a-z0-9.-]+$/i.test(String(url))) return sendJson(res, 400, { ok: false, error: 'Expected an https address' })
    tunnelUrl = url ? String(url) : ''
    await commit(() => ({})) // push a new revision so open screens redraw their QR codes
    return sendJson(res, 200, { ok: true, url: tunnelUrl })
  }

  if (req.method === 'POST' && pathname === '/api/reset') {
    if (PUBLIC_DEPLOYMENT) return sendJson(res, 403, { ok: false, error: 'Reset disabled in public deployment' })
    const allowed = role === 'admin' || (req.headers['x-dineflow-secret'] && safeEqual(req.headers['x-dineflow-secret'], ADMIN_SECRET))
    if (!allowed) return sendJson(res, 403, { ok: false, error: 'Admin only' })
    await serializeMutation(async () => {
    const fresh = createSeedState(Date.now(), '')
    fresh.meta.rev = (state.meta.rev || 0) + 1
    if (cloudStore) await cloudStore.save(fresh)
    state = fresh
    alertMemory.delayed.clear()
    alertMemory.tables = null
    afterChange()
    })
    return sendJson(res, 200, { ok: true })
  }

  return sendJson(res, 404, { ok: false, error: 'Not found' })
}

// ───────────────────────── static files (the built web app) ─────────────────────────

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain',
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    res.writeHead(503, { 'Content-Type': 'text/plain' })
    return res.end('DineFlow has not been built yet. Run: npm run build')
  }
  let rel = decodeURIComponent(pathname)
  if (rel === '/kiosk' || rel.startsWith('/kiosk/')) rel = '/kiosk.html' // the kiosk is its own page
  let file = path.normalize(path.join(DIST, rel))
  if (!file.startsWith(DIST)) { res.writeHead(403); return res.end() } // no path traversal
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (path.extname(rel)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found') }
    file = path.join(DIST, 'index.html') // single-page-app routes
  }
  const ext = path.extname(file)
  const immutable = file.includes(`${path.sep}assets${path.sep}`)
  res.writeHead(200, {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (req.method === 'HEAD') return res.end()
  fs.createReadStream(file).pipe(res)
}

// ───────────────────────── start ─────────────────────────

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://x').pathname
  try {
    if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname)
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end() }
    serveStatic(req, res, pathname)
  } catch (e) {
    if (!res.headersSent) sendJson(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Server error' })
    else res.end()
    if (!e.status) console.error(e)
  }
})
server.on('clientError', (_, socket) => socket.destroy())

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Is DineFlow already running? Use STOP_DEMO first, or set PORT in .env.`)
  else console.error(e)
  process.exit(1)
})

server.listen(PORT, HOST, () => {
  fs.writeFileSync(PID_FILE, String(process.pid))
  console.log(`DineFlow server running on port ${PORT}`)
  console.log(`  local:   http://localhost:${PORT}`)
  lanUrls().forEach((u) => console.log(`  network: ${u}`))
})

async function shutdown() {
  server.close()
  await mutationTail
  if (!cloudStore) persistNow()
  try { fs.unlinkSync(PID_FILE) } catch { /* already gone */ }
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
