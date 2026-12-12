// Tests integrations/n8n/menues-alerts.json against the real Menues server, without n8n or any account.
// A small stand-in reads the workflow file and runs it: the Code node and every {{ expression }} are the real ones,
// while the key check, repeat filter, Telegram and Google Sheets are simple imitations that record what they get.
// It proves the file's logic, not n8n itself: import it and repeat the live checks in integrations/n8n/README.md.
// Run: npm run test:n8n
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createAlertSender } from '../server/alerts.mjs'

const PORT = 5193, HOOK_PORT = 5192, KEY = 'test-alert-key-0123456789abcdef'
const BASE = `http://127.0.0.1:${PORT}`, HOOK = `http://127.0.0.1:${HOOK_PORT}/webhook/menues-alerts`
const raw = fs.readFileSync(new URL('../integrations/n8n/menues-alerts.json', import.meta.url), 'utf8')
const wf = JSON.parse(raw)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let passed = 0, failed = 0
const ok = (n, c, d = '') => { c ? passed++ : failed++; console.log(c ? '  ✓' : '  ✗', n, c ? '' : d) }

// ───────── the stand-in ─────────
const node = (name) => wf.nodes.find((n) => n.name === name)
const telegram = [], sheet = [], errors = []
let telegramUp = true, asleep = false

function evaluate(value, json, done) {
  if (typeof value !== 'string' || !value.startsWith('=')) return value
  const $ = (name) => ({ item: { json: done[name] } })
  const run = (src) => new Function('$json', '$', `return (${src})`)(json, $)
  const whole = value.match(/^=\{\{([\s\S]*)\}\}$/)
  return whole ? run(whole[1]) : value.slice(1).replace(/\{\{([\s\S]*?)\}\}/g, (_, src) => run(src))
}
const seen = new Set()
const run = {
  'n8n-nodes-base.webhook': (n, json) => [json],
  'n8n-nodes-base.removeDuplicates': (n, json, done) => {
    const id = evaluate(n.parameters.dedupeValue, json, done)
    if (seen.has(id)) return []
    seen.add(id)
    return [json]
  },
  'n8n-nodes-base.code': (n, json) => [new Function('$input', n.parameters.jsCode)({ all: () => [{ json }] })[0].json],
  'n8n-nodes-base.if': (n, json, done) => {
    const yes = n.parameters.conditions.conditions.every((c) => evaluate(c.leftValue, json, done) === c.rightValue)
    return yes ? [json, null] : [null, json]
  },
  'n8n-nodes-base.telegram': (n, json, done) => {
    if (!telegramUp) return [{ error: 'imitated Telegram failure' }]
    telegram.push({ chat: n.parameters.chatId, text: evaluate(n.parameters.text, json, done) })
    return [{ ok: true, result: { message_id: telegram.length } }]
  },
  'n8n-nodes-base.googleSheets': (n, json, done) => {
    sheet.push(Object.fromEntries(Object.entries(n.parameters.columns.value).map(([k, v]) => [k, evaluate(v, json, done)])))
    return [json]
  },
}
function walk(name, json, done = {}) {
  const n = node(name)
  const outputs = run[n.type](n, json, done)
  outputs.forEach((out, i) => {
    if (out) for (const next of wf.connections[name]?.main[i] || []) walk(next.node, out, { ...done, [name]: out })
  })
}
const start = wf.nodes.find((n) => n.type === 'n8n-nodes-base.webhook')
const standIn = http.createServer((req, res) => {
  let b = ''
  req.on('data', (c) => (b += c))
  req.on('end', () => {
    if (asleep) { res.writeHead(503); return res.end() }
    if (req.method !== start.parameters.httpMethod || req.url !== `/webhook/${start.parameters.path}`) { res.writeHead(404); return res.end() }
    if (start.parameters.authentication !== 'headerAuth' || req.headers['x-menues-key'] !== KEY) { res.writeHead(403); return res.end() }
    res.end('{"message":"Workflow was started"}') // answer first, then work, like responseMode "onReceived"
    try { walk(start.name, { headers: req.headers, body: JSON.parse(b) }) } catch (e) { errors.push(e.message) }
  })
}).listen(HOOK_PORT, '127.0.0.1')
const post = (body, key = KEY) => fetch(HOOK, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Menues-Key': key } : {}) }, body: JSON.stringify(body) })

// ───────── the file itself ─────────
console.log('\nWorkflow file')
ok('connects only nodes that exist', Object.entries(wf.connections).every(([from, c]) => node(from) && c.main.flat().every((t) => node(t.node))))
ok('answers at once and asks for the key', start.parameters.responseMode === 'onReceived' && start.parameters.authentication === 'headerAuth')
ok('holds credential names only', wf.nodes.every((n) => Object.values(n.credentials || {}).every((c) => Object.keys(c).join() === 'name')))
ok('chat ids and the sheet id are blanks to fill in', wf.nodes.filter((n) => n.type.endsWith('.telegram')).every((n) => /^PASTE_/.test(n.parameters.chatId)) && node('Log to Google Sheet').parameters.documentId.value === 'PASTE_SHEET_ID')
ok('has nothing that looks like a token', !/\d{8,}:[\w-]{30,}|AIza[\w-]{30,}|eyJ[\w-]{20,}/.test(raw))

// ───────── all five alerts, made by the real app ─────────
console.log('\nAll five alerts from the real Menues server')
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'menues-n8n-'))
const app = spawn('node', ['server/server.mjs'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir, SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', ALERT_WEBHOOK_URL: HOOK, ALERT_WEBHOOK_KEY: KEY }, stdio: ['ignore', 'pipe', 'inherit'] })
await new Promise((r) => app.stdout.on('data', (d) => String(d).includes('running') && r()))
async function api(method, url, body, cookie) {
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { json: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] }
}
const act = async (name, args, cookie) => (await api('POST', '/api/act', { name, args }, cookie)).json
const state = async (cookie) => (await api('GET', '/api/state', null, cookie)).json
const login = async (username, pin) => (await api('POST', '/api/login', { username, pin })).cookie
const until = async (event, ms = 5000) => { for (let t = 0; t < ms; t += 100) { const r = sheet.find((x) => x.Event === event); if (r) return r; await wait(100) } return null }
try {
  const admin = await login('admin', '9999'), staff = await login('staff', '1111'), kitchen = await login('kitchen', '2222')
  await act('updateSettings', { patch: { queueAlertThreshold: 3, graceMinutes: 0.02, autoNoShow: true } }, admin)

  const guest = await act('joinQueue', { phone: '9811111111', partySize: 2, name: 'Test Guest' })
  for (const phone of ['9822222222', '9833333333']) await act('joinQueue', { phone, partySize: 6 })
  await until('queue_threshold_exceeded')

  const task = (await state(kitchen)).tasks.find((t) => ['scheduled', 'preparing'].includes(t.status))
  await act('delayTask', { taskId: task.id, minutes: 5 }, kitchen)
  await until('kitchen_order_delayed')

  const busy = (await state(staff)).tables.find((t) => t.status === 'cleaning') || (await state(staff)).tables.find((t) => t.status === 'occupied')
  if (busy.status === 'occupied') await act('endSession', { tableId: busy.id }, staff)
  await act('setTableStatus', { tableId: busy.id, status: 'available' }, staff)
  await until('table_available')

  const dish = (await state()).menu.find((m) => m.portionsLeft !== 0 && m.available)
  const order = await act('createOrder', { type: 'preorder', entryId: guest.entry.id, session: guest.entry.sessionToken, items: [{ menuItemId: dish.id, qty: 1 }] })
  await act('payOrder', { orderId: order.order?.id, session: guest.entry.sessionToken, method: 'upi', outcome: 'fail' })
  await until('payment_failed')

  const free = (await state(staff)).tables.find((t) => t.status === 'available' && t.capacity >= 2)
  const called = await act('allocateTable', { entryId: guest.entry.id, tableId: free?.id }, staff)
  if (!called.ok) console.log('  allocateTable:', JSON.stringify(called).slice(0, 200))
  await until('customer_no_show', 30_000)
} finally { app.kill('SIGTERM') }

const EXPECT = { table_available: 'Staff', kitchen_order_delayed: 'Staff', queue_threshold_exceeded: 'Staff', customer_no_show: 'Staff', payment_failed: 'Manager' }
for (const [event, to] of Object.entries(EXPECT)) {
  const row = sheet.find((r) => r.Event === event)
  const text = row && telegram.find((t) => t.text.includes(row.Message.split('. ')[0].replace(/&/g, '&amp;')))
  ok(`${event} → ${to} chat, and a row in the sheet`, row?.['Sent to'] === to && row.Telegram === 'Sent' && row['Delay (s)'] >= 0 && row['Delay (s)'] < 10 && text?.chat === (to === 'Staff' ? 'PASTE_STAFF_GROUP_CHAT_ID' : 'PASTE_MANAGER_CHAT_ID'), JSON.stringify({ row, text }))
  if (text) console.log('      ' + text.text.replace('\n', '  |  '))
}
ok('no phone numbers or guest names in any message or row', !/98[0-9]{8}|Test Guest/.test(JSON.stringify([telegram, sheet])))
ok('no message has "undefined", "null" or "NaN" in it', !/undefined|null|NaN/.test(JSON.stringify([telegram, sheet])))

// ───────── things that go wrong ─────────
console.log('\nWhen things go wrong')
const sample = (id, extra = {}) => ({ id, event: 'table_available', restaurant: 'Menues', at: new Date().toISOString(), table: 'T09', capacity: 4, ...extra })
let before = [telegram.length, sheet.length]
const same = () => telegram.length === before[0] && sheet.length === before[1]
ok('a wrong key is refused and nothing is sent', (await post(sample('w1'), 'x'.repeat(31))).status === 403 && same())
ok('a missing key is refused and nothing is sent', (await post(sample('w2'), '')).status === 403 && same())
await post(sample('dup')); await post(sample('dup'))
ok('the same alert twice gives one message and one row', telegram.length === before[0] + 1 && sheet.length === before[1] + 1)

asleep = true
const sender = createAlertSender({ url: HOOK, key: KEY, retryDelaysMs: [150, 150], log: { warn() {} } })
sender.send('table_available', { at: new Date().toISOString(), table: 'T11', capacity: 2 })
await wait(80); asleep = false; await wait(400)
ok('an alert sent while n8n sleeps arrives on the retry', sheet.at(-1).Message.includes('T11') && sheet.at(-1).Attempt === 2, JSON.stringify(sheet.at(-1)))
await post(sample('late', { at: new Date(Date.now() - 150_000).toISOString() }))
ok('a late alert says so', telegram.at(-1).text.includes('Arrived 3 min late'), telegram.at(-1).text)
await post(sample('html', { event: 'kitchen_order_delayed', trigger: 'overdue', dish: 'Fish <b>& Chips', table: null, minutesLate: 4 }))
ok('odd characters in a dish name cannot break the message', telegram.at(-1).text.includes('Fish &lt;b&gt;&amp; Chips') && sheet.at(-1).Message.includes('Fish <b>& Chips'), telegram.at(-1).text)
await post(sample('new', { event: 'something_new' }))
ok('an unknown alert goes to the manager, not lost', telegram.at(-1).chat === 'PASTE_MANAGER_CHAT_ID')
telegramUp = false
await post(sample('tgdown'))
ok('if Telegram fails, the sheet still records it as FAILED', sheet.at(-1)['Alert id'] === 'tgdown' && sheet.at(-1).Telegram === 'FAILED')
ok('the workflow ran without errors', errors.length === 0, errors.join('; '))

standIn.close()
fs.rmSync(dataDir, { recursive: true, force: true })
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
