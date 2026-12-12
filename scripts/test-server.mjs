// API tests for the local server: roles, redaction, sessions, realtime, persistence, simulated payments, webhooks.
// Run: npm run test:server   (starts its own server on a spare port with a temporary database)
import { spawn } from 'node:child_process'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createAlertSender } from '../server/alerts.mjs'

const PORT = 5199, HOOK_PORT = 5198
const ALERT_KEY = 'test-alert-key-0123456789abcdef', INTEGRATION_KEY = 'test-integration-key-0123456789'
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'dineflow-test-'))
const BASE = `http://127.0.0.1:${PORT}`
let passed = 0, failed = 0
const ok = (n, c, d = '') => { c ? passed++ : failed++; console.log(c ? '  ✓' : '  ✗', n, c ? '' : d) }

// A fake n8n / Power Automate endpoint that records what it receives (body, path and headers).
const hookCalls = [], hookMeta = []
const hook = http.createServer((req, res) => {
  let b = ''
  req.on('data', (c) => (b += c))
  req.on('end', () => { hookCalls.push(JSON.parse(b)); hookMeta.push({ url: req.url, key: req.headers['x-menues-key'], attempt: req.headers['x-menues-attempt'] }); res.end('ok') })
}).listen(HOOK_PORT)

let proc
function start(extra = {}) {
  proc = spawn('node', ['server/server.mjs'], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, POWER_AUTOMATE_WEBHOOK_URL: `http://127.0.0.1:${HOOK_PORT}/flow`, ALERT_WEBHOOK_KEY: ALERT_KEY, INTEGRATION_API_KEY: INTEGRATION_KEY, ...extra },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  return new Promise((resolve) => proc.stdout.on('data', (d) => String(d).includes('running') && resolve()))
}
const stop = () => new Promise((r) => { proc.once('exit', r); proc.kill('SIGTERM') })

async function api(method, url, body, cookie) {
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: res.status, json, headers: res.headers }
}
const act = (name, args, cookie) => api('POST', '/api/act', { name, args }, cookie)
async function login(username, pin) {
  const r = await api('POST', '/api/login', { username, pin })
  return { r, cookie: r.headers.get('set-cookie')?.split(';')[0] }
}

await start()
console.log('\nBasics')
ok('health', (await api('GET', '/api/health')).json.ok)
const cfg = (await api('GET', '/api/config')).json
ok('config has public base url', !!cfg.publicBaseUrl && cfg.powerAutomate)
ok('sign-in pages may list the demo PINs while they work', cfg.demoLogins === true)

console.log('\nWhat each viewer receives')
const pub = (await api('GET', '/api/state')).json
ok('public state has no phone numbers', !JSON.stringify(pub).match(/\b9000020021\b|\b9[0-9]{9}\b/))
ok('public state has no personal-link secrets', !pub.queue.some((q) => q.sessionToken) && !JSON.stringify(pub).includes('sessionToken'))
ok('public state has no kiosk PIN, no payments, no customers', !('kioskPin' in pub.settings) && pub.payments.length === 0 && pub.customers.length === 0)
ok('public state has no 10-day history', !pub.orders.some((o) => o.history) && pub.orders.length < 20, String(pub.orders.length))
const bad = await login('staff', '0000')
ok('wrong PIN rejected', bad.r.status === 401)
const staff = await login('staff', '1111')
ok('staff login sets HttpOnly cookie', staff.r.status === 200 && /HttpOnly/i.test(staff.r.headers.get('set-cookie')) && /SameSite=Strict/i.test(staff.r.headers.get('set-cookie')))
const staffState = (await api('GET', '/api/state', null, staff.cookie)).json
ok('staff sees phones and personal links but not the kiosk PIN', staffState.queue.some((q) => q.phone) && staffState.queue.some((q) => q.sessionToken) && !('kioskPin' in staffState.settings))
const kitchen = await login('kitchen', '2222')
const kState = (await api('GET', '/api/state', null, kitchen.cookie)).json
ok('kitchen sees no phones', !JSON.stringify(kState).includes('"phone"'))
const admin = await login('admin', '9999')
const aState = (await api('GET', '/api/state', null, admin.cookie)).json
ok('admin gets history for analytics and the kiosk PIN', aState.orders.some((o) => o.history) && aState.settings.kioskPin === '1234')

console.log('\nRole enforcement')
ok('anonymous cannot allocate a table', (await act('allocateTable', { entryId: 'Q021', tableId: 'T03' })).status === 401)
ok('anonymous cannot change settings', (await act('updateSettings', { patch: { restaurantName: 'Hacked' } })).status === 401)
ok('anonymous cannot mark a dish ready', (await act('setTaskStatus', { taskId: 'KT00001', status: 'ready' })).status === 401)
ok('kitchen cannot change the menu', (await act('setAvailability', { id: 'M001', available: false }, kitchen.cookie)).status === 403)
ok('staff cannot change settings', (await act('updateSettings', { patch: { kioskPin: '9999' } }, staff.cookie)).status === 403)
ok('admin can change settings', (await act('updateSettings', { patch: { queueAlertThreshold: 4 } }, admin.cookie)).json.ok)
ok('unknown action rejected', (await act('__proto__', {})).status === 400)

console.log('\nKiosk registration and personal session')
const join = (await act('joinQueue', { phone: '98765 43210', partySize: 4, name: 'Prasad', source: 'staff' })).json
ok('join works without login', join.ok && join.entry.id === 'Q024')
ok('customer is given a personal secret', join.entry.sessionToken?.length >= 32)
ok('result does not leak the phone number', !JSON.stringify(join).includes('9876543210'))
ok('customer cannot pose as staff via source', (await api('GET', '/api/state', null, admin.cookie)).json.queue.find((q) => q.id === 'Q024').source === 'self')
const secret = join.entry.sessionToken
ok('duplicate phone refused', (await act('joinQueue', { phone: '9876543210', partySize: 2 })).json.error?.includes('already in the queue'))
ok('QR url would not contain the phone number', !secret.includes('9876543210'))
const opened = (await act('openSession', { session: secret })).json
ok('personal link opens its own entry', opened.ok && opened.entryId === 'Q024')
ok('wrong secret does not open', !(await act('openSession', { session: 'x'.repeat(32) })).json.ok)
ok('secret is not in the public state afterwards', !JSON.stringify((await api('GET', '/api/state')).json).includes(secret))
ok('customer cannot cancel someone else’s entry', (await act('cancelEntry', { entryId: 'Q021', session: secret })).status === 403)
ok('customer cannot cancel without the secret', (await act('cancelEntry', { entryId: 'Q024' })).status === 403)
ok('invalid phone rejected', !(await act('joinQueue', { phone: '12345', partySize: 2 })).json.ok)

console.log('\nOrders and payments')
const dish = pub.menu.find((m) => m.name === 'Butter Naan').id
ok('pre-order needs the owner’s secret', (await act('createOrder', { type: 'preorder', entryId: 'Q024', items: [{ menuItemId: dish, qty: 2 }] })).status === 403)
const o = (await act('createOrder', { type: 'preorder', entryId: 'Q024', session: secret, clientRequestId: 'r1', items: [{ menuItemId: dish, qty: 2 }] })).json
ok('pre-order created unpaid', o.ok && o.order.paymentStatus === 'pending')
const o2 = (await act('createOrder', { type: 'preorder', entryId: 'Q024', session: secret, clientRequestId: 'r1', items: [{ menuItemId: dish, qty: 2 }] })).json
ok('double submit returns the same order', o2.duplicate && o2.order.id === o.order.id)
ok('another customer cannot pay my order', (await act('payOrder', { orderId: o.order.id, mode: 'demo', outcome: 'success' })).status === 403)
const part = (await act('payOrder', { orderId: o.order.id, session: secret, outcome: 'success', amount: 1, allowPartial: true, idempotencyKey: 'part' })).json
ok('part payments are off on the server, even when the caller asks for them', !part.ok && part.error.includes('Part payments'), JSON.stringify(part))
const fail = (await act('payOrder', { orderId: o.order.id, session: secret, mode: 'demo', outcome: 'fail', idempotencyKey: 'a' })).json
ok('failed payment recorded, order still unpaid', fail.failed)
const spoof = (await act('payOrder', { orderId: o.order.id, session: secret, mode: 'razorpay_test', outcome: 'success', idempotencyKey: 'b' })).json
ok('payment mode is always the simulated one', spoof.ok && spoof.order.paymentMode === 'demo')
ok('payment marks the order paid', spoof.order.paymentStatus === 'paid')
const dup = (await act('payOrder', { orderId: o.order.id, session: secret, mode: 'demo', outcome: 'success', idempotencyKey: 'e' })).json
ok('second payment on a paid order is a no-op', dup.duplicate)

console.log('\nStaff and kitchen workflow over the API')
const sState = () => api('GET', '/api/state', null, staff.cookie).then((r) => r.json)
let st = await sState()
const freeTable = st.tables.find((t) => t.status === 'cleaning')
ok('seeded evening is present', st.queue.filter((q) => q.status === 'waiting').length === 4)
await act('endSession', { tableId: 'T04' }, staff.cookie)
await act('setTableStatus', { tableId: 'T04', status: 'available' }, staff.cookie)
ok('staff allocates T04 to Q024', (await act('allocateTable', { entryId: 'Q024', tableId: 'T04' }, staff.cookie)).json.ok)
ok('staff seats Q024', (await act('seatEntry', { entryId: 'Q024' }, staff.cookie)).json.ok)
st = await sState()
const t = st.tasks.find((x) => x.orderId === o.order.id)
ok('kitchen task now carries the table number', t.tableId === 'T04' && t.status === 'received')
ok('kitchen marks it preparing then ready', (await act('setTaskStatus', { taskId: t.id, status: 'preparing' }, kitchen.cookie)).json.ok && (await act('setTaskStatus', { taskId: t.id, status: 'ready' }, kitchen.cookie)).json.ok)
const pubAfter = (await api('GET', '/api/state')).json
ok('customer-visible order status updated to ready', pubAfter.orders.find((x) => x.id === o.order.id).status === 'ready')
ok('customer sees the in-app “order ready” update', pubAfter.notifications.some((n) => n.entryId === 'Q024' && n.kind === 'order_ready'))
ok('customer-visible entry shows the table', pubAfter.queue.find((q) => q.id === 'Q024').tableId === 'T04')
ok('QR table order allowed for the seated table', (await act('createOrder', { type: 'qr', tableId: 'T04', items: [{ menuItemId: dish, qty: 1 }] })).json.ok)
await act('setTableStatus', { tableId: 'T03', status: 'available' }, staff.cookie)
ok('walk-in demo shortcut works when enabled', (await act('seatWalkIn', { tableId: 'T03', partySize: 2 })).json.ok)
await act('updateSettings', { patch: { demoShortcuts: false } }, admin.cookie)
ok('walk-in shortcut blocked when disabled', (await act('seatWalkIn', { tableId: 'T01', partySize: 2 })).status === 403)

console.log('\nKiosk PIN')
ok('wrong kiosk PIN', !(await api('POST', '/api/kiosk-exit', { pin: '0000' })).json.ok)
ok('right kiosk PIN', (await api('POST', '/api/kiosk-exit', { pin: '1234' })).json.ok)
await act('updateSettings', { patch: { kioskPin: '5555' } }, admin.cookie)
ok('changed kiosk PIN is enforced', (await api('POST', '/api/kiosk-exit', { pin: '5555' })).json.ok && !(await api('POST', '/api/kiosk-exit', { pin: '1234' })).json.ok)

console.log('\nRealtime (Server-Sent Events)')
const events = []
const ctl = new AbortController()
const sse = fetch(BASE + '/api/events', { signal: ctl.signal }).then(async (res) => {
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value)
    let i
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, i); buf = buf.slice(i + 2)
      const m = chunk.match(/^event: state\ndata: (.*)$/m)
      if (m) events.push(JSON.parse(m[1]).meta.rev)
    }
  }
}).catch(() => {})
await new Promise((r) => setTimeout(r, 300))
const before = events.length
await act('updateSettings', { patch: { queueAlertThreshold: 5 } }, admin.cookie)
await act('updateSettings', { patch: { queueAlertThreshold: 4 } }, admin.cookie)
await new Promise((r) => setTimeout(r, 300))
ok('stream sent the initial state', before >= 1)
ok('every change is pushed to open screens', events.length > before, `${before} → ${events.length}`)
ok('revisions only go up', events.every((v, i) => i === 0 || v >= events[i - 1]))
ctl.abort(); await sse

console.log('\nPower Automate (optional webhook)')
await new Promise((r) => setTimeout(r, 300))
ok('table-available event reached the webhook', hookCalls.some((c) => c.event === 'table_available'), JSON.stringify(hookCalls.map((c) => c.event)))
for (const [i, phone] of ['9111111111', '9222222222', '9333333333'].entries()) await act('joinQueue', { phone, partySize: 6 })
await new Promise((r) => setTimeout(r, 400))
ok('queue-threshold event reached the webhook', hookCalls.some((c) => c.event === 'queue_threshold_exceeded' && c.waiting >= 4), JSON.stringify(hookCalls.map((c) => c.event)))
ok('failed-payment event reached the webhook', hookCalls.some((c) => c.event === 'payment_failed' && c.order), JSON.stringify(hookCalls.map((c) => c.event)))
ok('webhook payload has no phone numbers', !JSON.stringify(hookCalls).match(/9[0-9]{9}/))
ok('every alert has its own event id', hookCalls.length > 0 && hookCalls.every((c) => /^[0-9a-f-]{36}$/.test(c.id)) && new Set(hookCalls.map((c) => c.id)).size === hookCalls.length)
ok('every alert carries the shared key header', hookMeta.every((m) => m.key === ALERT_KEY && m.attempt === '1'))
ok('alert payloads carry no personal-link secrets or PINs', !JSON.stringify(hookCalls).includes(secret) && !JSON.stringify(hookCalls).match(/sessionToken|"pin"|kioskPin/i))
const kTasks = (await api('GET', '/api/state', null, kitchen.cookie)).json.tasks
const flagTask = kTasks.find((x) => ['scheduled', 'preparing'].includes(x.status))
ok('kitchen can flag a delay', !!flagTask && (await act('delayTask', { taskId: flagTask.id, minutes: 5 }, kitchen.cookie)).json.ok)
await new Promise((r) => setTimeout(r, 300))
ok('a flagged delay sends a kitchen-delay alert at once', hookCalls.some((c) => c.event === 'kitchen_order_delayed' && c.trigger === 'kitchen_flag' && c.minutesLate === 5 && c.dish === flagTask?.itemName), JSON.stringify(hookCalls.filter((c) => c.event === 'kitchen_order_delayed')))

console.log('\nPersistence and reset')
const revBefore = (await api('GET', '/api/health')).json.rev
await new Promise((r) => setTimeout(r, 600))
await stop()
ok('database file written', fs.existsSync(path.join(DATA, 'demo-db.json')))
await start({ ALERT_WEBHOOK_URL: `http://127.0.0.1:${HOOK_PORT}/n8n`, POWER_AUTOMATE_WEBHOOK_URL: '' })
const after = (await api('GET', '/api/state', null, staff.cookie)).json
ok('state survives a restart', after.queue.some((q) => q.id === 'Q024' && q.status === 'seated') && after.meta.rev >= revBefore)
ok('logins do not survive restart (re-login needed)', (await api('GET', '/api/me', null, staff.cookie)).json.role === null)
ok('reset needs admin', (await api('POST', '/api/reset')).status === 403)
const secretFile = fs.readFileSync(path.join(DATA, 'admin-secret.txt'), 'utf8').trim()
const resetRes = await fetch(BASE + '/api/reset', { method: 'POST', headers: { 'x-dineflow-secret': secretFile } })
ok('reset with the local secret works', resetRes.status === 200)
const reset = (await api('GET', '/api/state')).json
ok('back to the seeded evening (Q024 free again)', !reset.queue.some((q) => q.id === 'Q024') && reset.queue.filter((q) => q.status === 'waiting').length === 3)
ok('wrong secret rejected', (await fetch(BASE + '/api/reset', { method: 'POST', headers: { 'x-dineflow-secret': 'nope' } })).status === 403)

console.log('\nInventory, loyalty, floor plan and AI timing over the API')
const adm2 = await login('admin', '9999')
const stf2 = await login('staff', '1111')
const kit2 = await login('kitchen', '2222')
const adminView = (await api('GET', '/api/state', null, adm2.cookie)).json
const staffView2 = (await api('GET', '/api/state', null, stf2.cookie)).json
const kitView = (await api('GET', '/api/state', null, kit2.cookie)).json
const pubView = (await api('GET', '/api/state')).json
ok('admin receives ingredients, stock log and the model', adminView.ingredients.length > 20 && adminView.stockLog.length > 0 && adminView.ml?.samples > 100 && adminView.menu.every((m) => 'recipe' in m))
for (const [who, v] of [['staff', staffView2], ['kitchen', kitView], ['public', pubView]]) {
  ok(`${who} never receives recipes, ingredient prices or loyalty balances`, !v.ingredients && !v.stockLog && !v.loyaltyLog && v.menu.every((m) => !('recipe' in m)) && !JSON.stringify(v).includes('costPerUnit'))
}
ok('every viewer still sees sold-out status and the floor plan', pubView.menu.some((m) => 'portionsLeft' in m) && pubView.layout.zones.length >= 3 && pubView.tables.every((t) => 'x' in t))
ok('public orders carry no customer ids', pubView.orders.every((o) => !('customerId' in o)))
for (const name of ['upsertIngredient', 'receiveStock', 'saveFloorPlan', 'retrainPrepModel', 'adjustPoints', 'saveLoyaltyConfig', 'upsertCategory']) {
  ok(`${name}: public refused, staff refused, kitchen refused`, (await act(name, {})).status === 401 && (await act(name, {}, stf2.cookie)).status === 403 && (await act(name, {}, kit2.cookie)).status === 403)
}
const ing = adminView.ingredients[0]
const rcv = await act('receiveStock', { ingredientId: ing.id, qty: 2, costPerUnit: 111 }, adm2.cookie)
ok('admin can receive stock', rcv.json.ok && (await api('GET', '/api/state', null, adm2.cookie)).json.ingredients.find((i) => i.id === ing.id).stock === Math.round((ing.stock + 2) * 1000) / 1000)
const newDish = await act('upsertMenuItem', { item: { name: 'Test Thali', categoryId: adminView.categories[0].id, station: adminView.stations[0].id, price: 321, prepMin: 9, complexity: 2, veg: true, available: true, recipe: [{ ingredientId: ing.id, qty: 0.1 }] } }, adm2.cookie)
ok('admin can add a dish with a recipe', newDish.json.ok)
const thali = (await api('GET', '/api/state')).json.menu.find((m) => m.name === 'Test Thali')
ok('new dish appears on the public menu at once with portions left', thali?.price === 321 && thali.portionsLeft > 0 && !('recipe' in thali))
await act('upsertMenuItem', { item: { ...adminView.menu[0], price: 777 } }, adm2.cookie)
ok('price change reaches the public menu', (await api('GET', '/api/state')).json.menu.find((m) => m.id === adminView.menu[0].id).price === 777)
const fp = adminView.tables.map(({ id, capacity, zone, shape, x, y, w, h }) => ({ id, capacity, zone, shape, x, y, w, h }))
ok('floor plan with a bad zone is refused', !(await act('saveFloorPlan', { tables: fp.map((t, i) => (i ? t : { ...t, zone: 'Nowhere' })) }, adm2.cookie)).json.ok)
ok('floor plan can be saved by admin', (await act('saveFloorPlan', { tables: fp.map((t, i) => (i ? t : { ...t, x: 600, y: 400 })), items: adminView.layout.items }, adm2.cookie)).json.ok)
ok('retrain works for admin', (await act('retrainPrepModel', {}, adm2.cookie)).json.metrics?.maeMl > 0)

// loyalty through the personal link
const jn = (await act('joinQueue', { phone: '9811111111', partySize: 2, name: 'Rewards Rita' })).json
const rita = jn.entry.sessionToken
const mine = (await act('myLoyalty', { session: rita })).json
ok('guest sees only their own balance (welcome bonus)', mine.ok && mine.account.points >= 50 && !JSON.stringify(mine).includes('9811111111'))
ok('no link → no loyalty data', (await act('myLoyalty', {})).status === 403 && (await act('myLoyalty', { session: 'y'.repeat(32) })).status === 403)
const revBefore2 = (await api('GET', '/api/state')).json.meta.rev
await act('myLoyalty', { session: rita })
ok('reading rewards does not create a new revision', (await api('GET', '/api/state')).json.meta.rev === revBefore2)
ok('guest cannot redeem a reward they cannot afford', !(await act('createOrder', { type: 'preorder', entryId: jn.entry.id, session: rita, rewardId: 'R3', items: [{ menuItemId: dish, qty: 1 }] })).json.ok)
ok('guest cannot adjust points', (await act('adjustPoints', { customerId: 'C0001', points: 9999, session: rita })).status === 401)
const custs = (await api('GET', '/api/state', null, adm2.cookie)).json.customers
ok('admin sees members, staff and public do not', custs.length > 30 && staffView2.customers.length === 0 && pubView.customers.length === 0)

const kt2 = kitView.tasks.find((x) => ['scheduled', 'preparing'].includes(x.status))
await act('delayTask', { taskId: kt2?.id, minutes: 2 }, kit2.cookie)
await new Promise((r) => setTimeout(r, 300))
ok('ALERT_WEBHOOK_URL (new name) takes over from POWER_AUTOMATE_WEBHOOK_URL', hookMeta.at(-1)?.url === '/n8n' && hookCalls.at(-1)?.minutesLate === 2, JSON.stringify(hookMeta.at(-1)))

console.log('\nAlert delivery: retries, limits, never blocking')
const flaky = [], seenIds = new Set()
const flakyServer = http.createServer((req, res) => {
  let b = ''
  req.on('data', (c) => (b += c))
  req.on('end', () => {
    const body = JSON.parse(b)
    flaky.push({ id: body.id, attempt: req.headers['x-menues-attempt'], key: req.headers['x-menues-key'] })
    if (!seenIds.has(body.id)) { seenIds.add(body.id); res.writeHead(503); return res.end('asleep') } // first try fails, like a sleeping free host
    res.end('ok')
  })
}).listen(5197)
const quiet = { warn: () => {} }
const sender = createAlertSender({ url: 'http://127.0.0.1:5197/hook', key: ALERT_KEY, retryDelaysMs: [80, 80], log: quiet })
const t0 = Date.now()
const sentId = sender.send('table_available', { table: 'T09' })
ok('send() returns at once with an event id', Date.now() - t0 < 50 && /^[0-9a-f-]{36}$/.test(sentId))
await new Promise((r) => setTimeout(r, 600))
ok('a failed delivery is retried with the same event id', flaky.length === 2 && flaky.every((f) => f.id === sentId) && flaky[1].attempt === '2' && sender.stats.delivered === 1, JSON.stringify(flaky))
const deadSender = createAlertSender({ url: 'http://127.0.0.1:5196/nobody', retryDelaysMs: [20, 20], log: quiet })
deadSender.send('payment_failed', { order: 1001 })
await new Promise((r) => setTimeout(r, 400))
ok('an unreachable receiver gives up after the retries, without crashing', deadSender.stats.failed === 1 && deadSender.pending() === 0)
const fullSender = createAlertSender({ url: 'http://127.0.0.1:5196/nobody', retryDelaysMs: [60_000], maxPending: 2, log: quiet })
const ids = [1, 2, 3].map(() => fullSender.send('queue_threshold_exceeded', {}))
ok('the backlog is capped (oldest kept, extra dropped)', ids[2] === null && fullSender.stats.dropped === 1)
ok('alerts are off without a URL', createAlertSender({ url: '' }).send('x') === null)
flakyServer.close()

console.log('\nDaily KPI summary endpoint (for n8n)')
const kpiUrl = '/api/integrations/daily-kpis'
const kpiGet = (headers = {}, query = '') => fetch(BASE + kpiUrl + query, { headers })
ok('no key → refused', (await kpiGet()).status === 401)
ok('wrong key → refused', (await kpiGet({ 'X-Menues-Key': 'x'.repeat(INTEGRATION_KEY.length) })).status === 401)
ok('a signed-in admin cookie is not enough without the key', (await kpiGet({ Cookie: adm2.cookie })).status === 401)
const kpiRes = await kpiGet({ 'X-Menues-Key': INTEGRATION_KEY })
const kpi = await kpiRes.json()
ok('right key → today\'s totals', kpiRes.status === 200 && kpi.ok && kpi.source === 'live-demo' && kpi.timeZone === 'Asia/Kolkata' && typeof kpi.orders.netRevenue === 'number' && typeof kpi.queue.joined === 'number', JSON.stringify(kpi).slice(0, 200))
ok('KPI response has no phone numbers or personal links', !JSON.stringify(kpi).match(/9[0-9]{9}|sessionToken|customerId/))
ok('a chosen date works', (await (await kpiGet({ 'X-Menues-Key': INTEGRATION_KEY }, '?date=2026-01-01')).json()).orders.paid === 0)
ok('a malformed date is refused', (await kpiGet({ 'X-Menues-Key': INTEGRATION_KEY }, '?date=yesterday')).status === 400)
const revK = (await api('GET', '/api/health')).json.rev
await kpiGet({ 'X-Menues-Key': INTEGRATION_KEY })
ok('reading KPIs changes nothing', (await api('GET', '/api/health')).json.rev === revK)

console.log('\nStart-up checks for integration settings')
async function startFails(extra) {
  const p = spawn('node', ['server/server.mjs'], { env: { ...process.env, PORT: '5195', HOST: '127.0.0.1', DATA_DIR: path.join(DATA, 'startup-check'), ...extra }, stdio: ['ignore', 'ignore', 'pipe'] })
  let err = ''
  p.stderr.on('data', (d) => (err += d))
  const timer = setTimeout(() => p.kill('SIGTERM'), 4000)
  const code = await new Promise((r) => p.on('exit', r))
  clearTimeout(timer)
  return { code, err }
}
const shortKey = await startFails({ ALERT_WEBHOOK_KEY: 'too-short' })
ok('a short alert key stops the server from starting', shortKey.code !== 0 && shortKey.err.includes('at least 24 characters'))
const badZone = await startFails({ MENUES_TIME_ZONE: 'Mars/Olympus' })
ok('an unknown time zone stops the server from starting', badZone.code !== 0 && badZone.err.includes('time zone'))

console.log('\nLogin throttling and limits')
let last
for (let i = 0; i < 12; i++) last = await api('POST', '/api/login', { username: 'staff', pin: 'bad' + i })
ok('repeated bad logins are throttled', last.status === 429)
const forged = await fetch(BASE + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.99' }, body: JSON.stringify({ username: 'staff', pin: 'bad-x' }) })
ok('a made-up X-Forwarded-For header does not get round the limit', forged.status === 429)
const big = await fetch(BASE + '/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(1_100_000) }).catch(() => ({ status: 413 }))
ok('oversized request refused', big.status === 413 || big.status === 400)

console.log('\nBehind a hosting proxy (Render)')
await stop()
await start({ TRUSTED_PROXY_HOPS: '1' })
const joinFrom = async (forwardedFor, n) => (await fetch(BASE + '/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': forwardedFor }, body: JSON.stringify({ name: 'joinQueue', args: { phone: '97' + String(10000000 + n), partySize: 2, name: 'Proxy Test ' + n } }) })).status
const fromA = []
for (let i = 0; i < 16; i++) fromA.push(await joinFrom('198.51.100.1, 203.0.113.7', i))
ok('one phone is limited to 15 sign-ups a minute', fromA.slice(0, 15).every((s) => s === 200) && fromA[15] === 429, fromA.join(','))
ok('another phone behind the same proxy can still sign up', (await joinFrom('198.51.100.1, 203.0.113.8', 50)) === 200)
ok('changing the forgeable left part does not help the limited phone', (await joinFrom('192.0.2.44, 203.0.113.7', 51)) === 429)

console.log('\nChanged PINs')
await stop()
await start({ ADMIN_PIN: '48291736' })
ok('demo PINs are no longer listed once any PIN is changed', (await api('GET', '/api/config')).json.demoLogins === false)
ok('the old demo PIN stops working', (await login('admin', '9999')).r.status === 401)
ok('the new PIN works', (await login('admin', '48291736')).r.status === 200)

await stop()
hook.close()
fs.rmSync(DATA, { recursive: true, force: true })
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
