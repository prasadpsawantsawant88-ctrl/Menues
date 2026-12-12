// Outgoing alerts to an automation tool (n8n, Power Automate or anything that accepts a JSON POST).
//
// For the restaurant this is fire-and-forget: send() returns at once, delivery runs in the background
// and can never block or fail a restaurant action. Because a free-tier automation host may be asleep,
// a failed delivery is retried a few times. Every event carries a unique id, so the receiver can drop
// the duplicate that a retry may cause. With a key configured, every request carries it in the
// X-Menues-Key header, so the receiver can reject alerts that did not come from this app.
import crypto from 'node:crypto'

export const DEFAULT_RETRY_DELAYS_MS = [30_000, 90_000, 120_000] // first try now, then 30 s, 90 s and 120 s after each failure (~4 min in all): a sleeping free n8n can take 2 min to wake

export function createAlertSender({
  url = '',
  key = '',
  retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
  timeoutMs = 10_000,
  maxPending = 200, // bounded: a dead receiver can never make the app's memory grow without limit
  fetchImpl = globalThis.fetch,
  log = console,
} = {}) {
  const stats = { queued: 0, delivered: 0, failed: 0, dropped: 0 }
  let pending = 0

  async function deliver(payload, attempt) {
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Menues-Attempt': String(attempt + 1), ...(key ? { 'X-Menues-Key': key } : {}) },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      stats.delivered++
      pending--
    } catch (e) {
      if (attempt < retryDelaysMs.length) {
        const timer = setTimeout(() => deliver(payload, attempt + 1), retryDelaysMs[attempt])
        timer.unref?.() // a pending retry never keeps the server process alive
        return
      }
      stats.failed++
      pending--
      log.warn?.(`Alert ${payload.event} (${payload.id}) not delivered after ${attempt + 1} attempts: ${e.message}`)
    }
  }

  // Returns the event id, or null when alerts are off or the backlog is full.
  function send(event, data = {}) {
    if (!url) return null
    if (pending >= maxPending) {
      stats.dropped++
      return null
    }
    const payload = { id: crypto.randomUUID(), event, ...data }
    pending++
    stats.queued++
    deliver(payload, 0)
    return payload.id
  }

  return { send, enabled: !!url, stats, pending: () => pending }
}
