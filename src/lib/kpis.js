// One day's KPIs as plain totals, for automation tools (the n8n daily summary reads this through
// GET /api/integrations/daily-kpis). Totals only: never names, phone numbers, personal links or customer ids.
// Covers the live restaurant only. The 10 days of synthetic seed history (records marked `history`) are
// left out, so every figure here comes from what actually happened in the running demo.
import { MIN } from './util.js'

export const DEFAULT_TIME_ZONE = 'Asia/Kolkata'

// Calendar day (YYYY-MM-DD) of a timestamp in the restaurant's time zone.
export function dayInZone(ms, timeZone = DEFAULT_TIME_ZONE) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
}

export const isDateKey = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'))

const r1 = (n) => Math.round(n * 10) / 10
const mean = (a) => (a.length ? r1(a.reduce((x, y) => x + y, 0) / a.length) : null)
function p90(a) {
  if (!a.length) return null
  const sorted = [...a].sort((x, y) => x - y)
  return r1(sorted[Math.ceil(0.9 * sorted.length) - 1]) // nearest-rank 90th percentile
}

export function dailyKpis(state, { date, timeZone = DEFAULT_TIME_ZONE, now = Date.now() } = {}) {
  const day = date || dayInZone(now, timeZone)
  const on = (ms) => ms != null && dayInZone(ms, timeZone) === day
  const live = (x) => !x.history

  const queue = state.queue.filter(live)
  const joined = queue.filter((q) => on(q.joinedAt))
  const seatedFromQueue = queue.filter((q) => on(q.seatedAt))
  const waits = seatedFromQueue.filter((q) => q.joinedAt).map((q) => (q.seatedAt - q.joinedAt) / MIN)
  const ended = (status) => queue.filter((q) => q.status === status && on(q.endedAt)).length

  const sessions = state.sessions.filter(live).filter((s) => on(s.seatedAt))
  const finished = sessions.filter((s) => s.endedAt)

  const orders = state.orders.filter(live).filter((o) => on(o.paidAt))
  const gross = orders.reduce((n, o) => n + (o.total || 0), 0)
  const refunds = orders.reduce((n, o) => n + (o.refundedAmount || 0), 0)
  const orderIds = new Set(orders.map((o) => o.id))
  const dishCount = {}
  for (const i of state.orderItems) {
    if (orderIds.has(i.orderId) && i.status !== 'cancelled') dishCount[i.name] = (dishCount[i.name] || 0) + i.qty
  }
  const topDishes = Object.entries(dishCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([name, qty]) => ({ name, qty }))

  // A dish is late when it cooked (or has been cooking) more than 3 minutes past its planned time,
  // the same rule the kitchen-delay alert uses.
  const cooked = state.tasks.filter(live).filter((t) => on(t.startedAt))
  const late = cooked.filter((t) => ((t.readyAt || (t.status === 'preparing' ? now : t.startedAt)) - t.startedAt) / MIN > t.durationMin + 3)
  const flagged = state.tasks.filter(live).filter((t) => (t.delayMin || 0) > 0 && (on(t.startedAt) || on(t.createdAt)))

  return {
    date: day,
    timeZone,
    source: 'live-demo',
    generatedAt: new Date(now).toISOString(),
    queue: {
      joined: joined.length,
      seated: seatedFromQueue.length,
      noShows: ended('no_show'),
      cancelled: ended('cancelled') + ended('abandoned'),
      waitingNow: day === dayInZone(now, timeZone) ? queue.filter((q) => q.status === 'waiting').length : null,
      avgWaitMin: mean(waits),
      p90WaitMin: p90(waits),
    },
    tables: {
      partiesSeated: sessions.length, // includes walk-ins seated without queueing
      covers: sessions.reduce((n, s) => n + (s.partySize || 0), 0),
      partiesLeft: finished.length,
      avgDiningMin: mean(finished.map((s) => (s.endedAt - s.seatedAt) / MIN)),
    },
    orders: {
      paid: orders.length,
      currency: 'INR',
      grossRevenue: gross,
      refunds,
      netRevenue: gross - refunds,
      avgOrderValue: orders.length ? Math.round(gross / orders.length) : null,
      topDishes,
    },
    kitchen: {
      dishesStarted: cooked.length,
      lateDishes: late.length,
      delaysFlagged: flagged.length,
    },
    payments: {
      failed: (state.payments || []).filter((p) => p.status === 'failed' && on(p.createdAt)).length,
    },
  }
}
