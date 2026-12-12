// DineFlow actions — every state change in the app goes through one of these functions.
// Each takes (state, args, now), mutates the state it is given and returns a result.
// They throw Error(message) for invalid input; the store turns that into { ok: false, error }.

import { MIN, normalizePhone, isValidPhone, cleanText, pad, newSessionToken } from './util.js'
import {
  sortedWaiting,
  suggestEntryForTable,
  itemDuration,
  schedulePreorderTasks,
  expectedSeatAtForEntry,
  computeKitchenPlan,
  findSlot,
  diningMinutes,
  predictWait,
  setPrepModel,
} from './engines.js'
import { trainPrepModel, newSamplesSince } from './ml.js'
import { applyOrderItems, assertInStock, isOrderable, refreshPortions } from './inventory.js'
import { DEFAULT_LOYALTY, account, addPoints, pointsForSpend, publicAccount } from './loyalty.js'
import { ADMIN_ACTIONS_IMPL } from './admin-actions.js'

const ACTIVE_ENTRY = ['waiting', 'called']
function reservationConflict(state, tableId, party, now, exceptId) {
  const end = now + (diningMinutes(state.settings, party, now) + state.settings.cleaningMinutes + state.settings.graceMinutes) * MIN
  return (state.reservations || []).some(r => r.id !== exceptId && r.tableId === tableId && ['confirmed','arrived'].includes(r.status) && r.startsAt < end && r.endsAt > now)
}

// ───────────────────────── helpers ─────────────────────────

function nextId(state, key, prefix, width = 4) {
  state.counters[key] = (state.counters[key] || 0) + 1
  return prefix + pad(state.counters[key], width)
}

// In-app update shown on the customer's own page (and in the staff "customer updates" log).
// There is no SMS in DineFlow: nothing here ever leaves the app.
export function notify(state, { kind, body, entryId, orderId }, now) {
  state.notifications.unshift({
    id: nextId(state, 'notification', 'N', 5),
    kind,
    body,
    entryId: entryId || null,
    orderId: orderId || null,
    createdAt: now,
  })
  state.notifications.length = Math.min(state.notifications.length, 200)
}

function findEntry(state, id) {
  const e = state.queue.find((q) => q.id === id)
  if (!e) throw new Error('Queue entry not found')
  return e
}
function findTable(state, id) {
  const t = state.tables.find((x) => x.id === id)
  if (!t) throw new Error('Table not found')
  return t
}
function findOrder(state, id) {
  const o = state.orders.find((x) => x.id === id)
  if (!o) throw new Error('Order not found')
  return o
}
function findTask(state, id) {
  const t = state.tasks.find((x) => x.id === id)
  if (!t) throw new Error('Kitchen task not found')
  return t
}

export function maxCapacity(state) {
  return Math.max(...state.tables.filter((t) => t.status !== 'blocked').map((t) => t.capacity))
}

// Order status is derived from its dishes.
export function syncOrderStatus(state, orderId, now) {
  const order = state.orders.find((o) => o.id === orderId)
  if (!order || order.paymentStatus !== 'paid') return
  const tasks = state.tasks.filter((t) => t.orderId === orderId)
  const live = tasks.filter((t) => t.status !== 'cancelled')
  const prev = order.status
  if (!live.length) order.status = 'cancelled'
  else if (live.every((t) => t.status === 'served')) order.status = 'served'
  else if (live.every((t) => ['ready', 'served'].includes(t.status))) order.status = 'ready'
  else if (live.some((t) => ['preparing', 'ready', 'served'].includes(t.status))) order.status = 'preparing'
  else if (live.some((t) => t.status === 'received')) order.status = 'received'
  else order.status = 'scheduled'
  if (order.status === 'ready' && prev !== 'ready' && !order.readyAt) {
    order.readyAt = now
    if (order.queueEntryId) notify(state, { kind: 'order_ready', entryId: order.queueEntryId, body: `Your order ${order.orderNo} is ready!`, orderId: order.id }, now)
  }
  if (order.status === 'served' && !order.servedAt) order.servedAt = now
}

function refundItem(state, order, amountExcludingTax, now) {
  const previousBase = order.refundedBase ?? (order.total > 0 ? (order.refundedAmount || 0) * order.subtotal / order.total : 0)
  const nextBase = Math.min(order.subtotal, previousBase + amountExcludingTax)
  const target = order.subtotal > 0 ? Math.round(order.total * nextBase / order.subtotal) : 0
  const amount = Math.max(0, Math.min(order.total - (order.refundedAmount || 0), target - (order.refundedAmount || 0)))
  order.refundedBase = nextBase
  let refundLeft = amount
  for (const payment of state.payments.filter(p=>p.orderId===order.id && p.status==='paid')) {
    const part = Math.min(refundLeft, Math.max(0,payment.amount-(payment.refundedAmount||0)))
    payment.refundedAmount=(payment.refundedAmount||0)+part
    refundLeft-=part
  }
  order.refundedAmount = (order.refundedAmount || 0) + amount
  const customer = state.customers.find((c) => c.id === order.customerId)
  if (customer && nextBase > previousBase) {
    account(customer)
    customer.totalSpend = Math.max(0, customer.totalSpend - amount)
    const reversal = Math.floor((order.pointsEarned || 0) * nextBase / (order.subtotal || 1)) - (order.pointsReversed || 0)
    if (reversal > 0) {
      addPoints(state, customer, -reversal, 'refund_reversal', now, { orderId: order.id })
      order.pointsReversed = (order.pointsReversed || 0) + reversal
      customer.lifetimePoints = Math.max(0, customer.lifetimePoints - reversal)
    }
    if (nextBase >= order.subtotal && order.rewardPoints && !order.rewardRestored) {
      addPoints(state, customer, order.rewardPoints, 'reward_restored', now, { orderId: order.id })
      customer.lifetimePoints -= order.rewardPoints
      order.rewardRestored = true
    }
  }
  return amount
}

function cancelOrderCompletely(state, order, reason, now) {
  if (order.paymentStatus === 'paid') {
    const unstarted = state.orderItems.filter((i) => i.orderId === order.id && !i.refunded && state.tasks.some((t) => t.orderItemId === i.id && ['scheduled', 'received'].includes(t.status)))
    for (const item of unstarted) {
      const menu = state.menu.find((m) => m.id === item.menuItemId)
      if (menu && menu.stock != null) menu.stock += item.qty
    }
    applyOrderItems(state, unstarted, +1, now, order.id, 'reservation_release')
    for (const item of unstarted) item.inventoryStatus = 'released'
  }
  state.tasks.forEach((t) => {
    if (t.orderId === order.id && ['scheduled', 'received', 'preparing', 'ready'].includes(t.status)) t.status = 'cancelled'
  })
  state.orderItems.forEach((i) => {
    if (i.orderId === order.id && i.status !== 'served') {
      if (i.inventoryStatus === 'consumed') { i.inventoryStatus = 'wasted'; i.wastedAt = now }
      i.status = 'cancelled'
    }
  })
  if (order.paymentStatus === 'paid') {
    const payment = state.payments.find((p) => p.orderId === order.id && p.status === 'paid')
    const unserved = state.orderItems.filter((i) => i.orderId === order.id && i.status === 'cancelled' && !i.refunded)
    const amt = unserved.reduce((s, i) => s + i.unitPrice * i.qty, 0)
    unserved.forEach((i) => (i.refunded = true))
    if (amt > 0) refundItem(state, order, amt, now)
    if (payment) payment.status = payment.refundedAmount >= order.total ? 'refund_initiated' : payment.status
    order.paymentStatus = order.refundedAmount >= order.total ? 'refund_initiated' : order.paymentStatus
  }
  order.status = 'cancelled'
  order.cancelReason = reason
  order.cancelledAt = now
}

// ───────────────────────── queue ─────────────────────────

export function joinQueue(state, { phone, partySize, name, preference, source = 'self', reservationId }, now) {
  if (!isValidPhone(phone)) throw new Error('Enter a valid 10-digit Indian mobile number')
  const party = Number(partySize)
  if (!Number.isInteger(party) || party < 1) throw new Error('Party size must be a whole number of at least 1')
  const cap = maxCapacity(state)
  if (party > cap) throw new Error(`We can seat parties of up to ${cap}. Please speak to the host for larger groups.`)
  const p = normalizePhone(phone)

  // Same phone already in the queue: refuse. (Handing back the existing personal link would let
  // anyone who types a stranger's number take over that person's queue page.)
  const existing = state.queue.find((q) => q.phone === p && (ACTIVE_ENTRY.includes(q.status) || (q.status === 'seated' && state.sessions.some((s) => s.id === q.sessionId && s.status === 'active'))))
  if (existing) throw new Error(`This number is already in the queue as ${existing.id}. Please ask the host if you need your QR code again.`)

  let customer = state.customers.find((c) => c.phone === p)
  if (!customer) {
    customer = { id: nextId(state, 'customer', 'C', 4), phone: p, name: cleanText(name, 40), createdAt: now }
    state.customers.push(customer)
    const loyalty = state.settings.loyalty
    if (loyalty?.enabled && loyalty.welcomeBonus > 0) addPoints(state, account(customer), loyalty.welcomeBonus, 'welcome', now, { note: 'Welcome bonus' })
  } else if (name && !customer.name) customer.name = cleanText(name, 40)

  const entry = {
    id: 'Q' + pad(state.counters.queue++, 3),
    customerId: customer.id,
    phone: p,
    name: cleanText(name, 40) || customer.name || '',
    partySize: party,
    preference: ['Any', ...zoneNames(state)].includes(preference) ? preference : 'Any',
    status: 'waiting',
    source,
    // Personal link secret: long, random, never contains the phone number. Expires.
    sessionToken: newSessionToken(),
    sessionExpiresAt: now + (state.settings.sessionHours || 6) * 60 * MIN,
    joinedAt: now,
    skipCount: 0,
    priority: 0,
    tableId: null,
    preorderOrderId: null,
  }
  // Remember what we promised at join time (used for the progress bar and for prediction accuracy).
  const promise = predictWait(state, { partySize: party, preference: entry.preference }, now)
  entry.predictedWaitMin = promise.waitMin ?? 0
  entry.initialAhead = promise.groupsAhead
  state.queue.push(entry)

  // Is there a free table that fairly belongs to this group? Then seat them straight away.
  const free = state.tables
    .filter((t) => t.status === 'available' && t.capacity >= party && !reservationConflict(state, t.id, party, now))
    .sort((a, b) => a.capacity - b.capacity)
  for (const table of reservationId ? [] : free) {
    const suggestion = suggestEntryForTable(state, table)
    if (suggestion && suggestion.entry.id === entry.id) {
      allocateTable(state, { entryId: entry.id, tableId: table.id }, now)
      return { entry, table, seatedImmediately: true }
    }
  }

  notify(state, { kind: 'queue_joined', entryId: entry.id, body: `You are in the queue as ${entry.id}. This page updates by itself when your table is ready.` }, now)
  return { entry }
}

export function cancelEntry(state, { entryId, by = 'staff', reason = '' }, now) {
  const entry = findEntry(state, entryId)
  if (!ACTIVE_ENTRY.includes(entry.status)) throw new Error('This queue entry is no longer active')
  entry.status = by === 'customer' ? 'abandoned' : by === 'system' ? 'no_show' : 'cancelled'
  entry.endedAt = now
  entry.cancelReason = reason
  if (entry.tableId) {
    const table = state.tables.find((t) => t.id === entry.tableId)
    if (table && table.status === 'reserved' && table.heldFor === entry.id) {
      table.status = 'available'
      table.heldFor = null
    }
  }
  // Pre-order: stop the kitchen and mark a (test) refund.
  const order = entry.preorderOrderId && state.orders.find((o) => o.id === entry.preorderOrderId)
  state.orders
    .filter((o) => o.queueEntryId === entry.id && o.status !== 'cancelled' && o.status !== 'served')
    .forEach((o) => cancelOrderCompletely(state, o, `Queue entry ${entry.status}`, now))
  if (order) order.queueCancelled = true
  notify(
    state,
    { kind: 'queue_cancelled', entryId: entry.id, body: `${entry.id} has been cancelled${state.orders.some((o) => o.queueEntryId === entry.id && o.paymentStatus === 'refund_initiated') ? '. A refund for your pre-order has been initiated (test mode).' : '.'}` },
    now,
  )
  return { entry }
}

export function updateEntry(state, { entryId, partySize, bumpPriority, manualSeatAt, clearManualSeat }, now) {
  const entry = findEntry(state, entryId)
  if (!ACTIVE_ENTRY.includes(entry.status)) throw new Error('This queue entry is no longer active')
  if (partySize != null) {
    const n = Number(partySize)
    if (!Number.isInteger(n) || n < 1) throw new Error('Invalid party size')
    if (n > maxCapacity(state)) throw new Error('No table is large enough for that party size')
    if (entry.status === 'called') {
      const table = findTable(state, entry.tableId)
      if (n > table.capacity) throw new Error(`Table ${table.id} seats ${table.capacity}. Release the table first.`)
    }
    entry.partySize = n
  }
  if (bumpPriority) entry.priority = Math.max(0, ...state.queue.map((q) => q.priority || 0)) + 1
  if (manualSeatAt) entry.manualSeatAt = manualSeatAt
  if (clearManualSeat) entry.manualSeatAt = null
  return { entry }
}

export function allocateTable(state, { entryId, tableId }, now) {
  const entry = findEntry(state, entryId)
  const table = findTable(state, tableId)
  if (entry.status !== 'waiting') throw new Error('Only waiting groups can be given a table')
  if (table.status !== 'available') throw new Error(`Table ${table.id} is not available`)
  if (table.capacity < entry.partySize) throw new Error(`Table ${table.id} seats ${table.capacity}, party is ${entry.partySize}`)

  if (reservationConflict(state, table.id, entry.partySize, now, entry.reservationId)) throw new Error('Table is held for an upcoming reservation')

  // Everyone who fits this table and was passed over gets one skip (fairness rule).
  sortedWaiting(state)
    .filter((q) => q.id !== entry.id)
    .filter((q) => (q.priority || 0) > (entry.priority || 0) || (q.priority === entry.priority && q.joinedAt < entry.joinedAt))
    .filter((q) => q.partySize <= table.capacity)
    .forEach((q) => (q.skipCount = (q.skipCount || 0) + 1))

  entry.status = 'called'
  entry.calledAt = now
  entry.tableId = table.id
  entry.ackAt = null
  table.status = 'reserved'
  table.heldFor = entry.id

  notify(
    state,
    { kind: 'table_ready', entryId: entry.id, body: `Your table ${table.id} is ready! Please come to the host stand within ${state.settings.graceMinutes} minutes.` },
    now,
  )
  rescheduleEntryOrders(state, entry, now, true)
  return { entry, table }
}

// The customer's phone opens its personal link. Returns which queue entry the secret belongs to.
export function openSession(state, { session }, now) {
  const entry = state.queue.find((q) => q.sessionToken && session && q.sessionToken === session)
  if (!entry) throw new Error('This link is not valid. Please scan the QR code at the entrance again.')
  if (entry.sessionExpiresAt && entry.sessionExpiresAt < now) throw new Error('This link has expired. Please ask the host for a new QR code.')
  if (!entry.sessionOpenedAt) entry.sessionOpenedAt = now // lets the kiosk show "scanned"
  return { entryId: entry.id }
}

// Staff only: replace a lost or leaked personal link with a fresh one.
export function renewSession(state, { entryId }, now) {
  const entry = findEntry(state, entryId)
  if (!ACTIVE_ENTRY.includes(entry.status) && !(entry.status === 'seated' && state.sessions.some(s => s.id === entry.sessionId && s.status === 'active'))) throw new Error('Only active visits can receive a new personal link')
  entry.sessionToken = newSessionToken()
  entry.sessionExpiresAt = now + (state.settings.sessionHours || 6) * 60 * MIN
  entry.sessionOpenedAt = null
  return { entry }
}

export function ackCall(state, { entryId }, now) {
  const entry = findEntry(state, entryId)
  if (entry.status !== 'called') throw new Error('Your table is not ready yet')
  entry.ackAt = now
  return { entry }
}

export function releaseTable(state, { entryId }, now) {
  // Staff changed their mind: put the group back into the queue (keeps its place).
  const entry = findEntry(state, entryId)
  if (entry.status !== 'called') throw new Error('Nothing to release')
  const table = state.tables.find((t) => t.id === entry.tableId)
  if (table && table.heldFor === entry.id) {
    table.status = 'available'
    table.heldFor = null
  }
  entry.status = 'waiting'
  entry.tableId = null
  entry.calledAt = null
  rescheduleEntryOrders(state, entry, now, true)
  return { entry }
}

export function seatEntry(state, { entryId }, now) {
  const entry = findEntry(state, entryId)
  if (entry.status !== 'called') throw new Error('Allocate a table before seating the group')
  const table = findTable(state, entry.tableId)
  const session = {
    id: nextId(state, 'session', 'S', 4),
    tableId: table.id,
    queueEntryId: entry.id,
    customerId: entry.customerId,
    partySize: entry.partySize,
    seatedAt: now,
    expectedDepartAt: now + diningMinutes(state.settings, entry.partySize, now) * MIN,
    status: 'active',
  }
  state.sessions.push(session)
  table.status = 'occupied'
  table.heldFor = null
  table.sessionId = session.id
  entry.status = 'seated'
  entry.seatedAt = now
  entry.sessionId = session.id
  entry.sessionExpiresAt = Math.max(entry.sessionExpiresAt || 0, now + (state.settings.sessionHours || 6) * 60 * MIN) // keep ordering from the same phone

  // Pre-orders: link them to the table and start cooking everything that is still scheduled.
  state.orders
    .filter((o) => o.queueEntryId === entry.id && !['cancelled', 'served'].includes(o.status))
    .forEach((o) => {
      o.tableId = table.id
      o.sessionId = session.id
      o.clockStartAt = now
      state.tasks
        .filter((t) => t.orderId === o.id && t.status === 'scheduled')
        .forEach((t) => {
          t.status = 'received'
          t.tableId = table.id
          t.createdAt = Math.min(t.createdAt, now)
        })
      state.tasks.filter((t) => t.orderId === o.id).forEach((t) => (t.tableId = table.id))
      syncOrderStatus(state, o.id, now)
    })
  return { session, table }
}

export function seatWalkIn(state, { tableId, partySize }, now) {
  const table = findTable(state, tableId)
  const n = Number(partySize)
  if (table.status !== 'available') throw new Error(`Table ${table.id} is not available`)
  if (!Number.isInteger(n) || n < 1 || n > table.capacity) throw new Error(`Party size must be between 1 and ${table.capacity}`)
  if (reservationConflict(state, table.id, n, now)) throw new Error('Table is held for an upcoming reservation')
  const session = {
    id: nextId(state, 'session', 'S', 4),
    tableId: table.id,
    queueEntryId: null,
    customerId: null,
    partySize: n,
    seatedAt: now,
    expectedDepartAt: now + diningMinutes(state.settings, n, now) * MIN,
    status: 'active',
  }
  state.sessions.push(session)
  table.status = 'occupied'
  table.sessionId = session.id
  return { session, table }
}

export function endSession(state, { tableId }, now) {
  const table = findTable(state, tableId)
  if (table.status !== 'occupied') throw new Error('Table is not occupied')
  const session = state.sessions.find((s) => s.id === table.sessionId)
  if (session) {
    const unresolved = state.orders.filter((o) => o.sessionId === session.id && (!['served', 'cancelled'].includes(o.status) || (o.status !== 'cancelled' && o.paymentStatus !== 'paid')))
    if (unresolved.length) {
      // Say exactly what is left, so staff know what to do next.
      const dishes = state.tasks.filter((t) => unresolved.some((o) => o.id === t.orderId) && !['served', 'cancelled'].includes(t.status)).map((t) => t.itemName)
      const unpaid = unresolved.filter((o) => o.paymentStatus !== 'paid').map((o) => o.orderNo)
      const left = [dishes.length && `not served yet: ${dishes.join(', ')}`, unpaid.length && `not paid: order ${unpaid.join(', ')}`].filter(Boolean).join('; ')
      throw new Error(`${table.id} cannot be closed. ${left ? left[0].toUpperCase() + left.slice(1) : 'An order is still open'}. Finish or cancel it first.`)
    }
    session.status = 'ended'
    session.endedAt = now
    for (const request of state.serviceRequests || []) if (request.sessionId === session.id && request.status === 'open') { request.status = 'closed'; request.resolvedAt = now }
    const booking = (state.reservations || []).find(r => r.sessionId === session.id && r.status === 'arrived')
    if (booking) { booking.status = 'completed'; booking.completedAt = now }
    const entry = state.queue.find((q) => q.id === session.queueEntryId)
    if (entry) { entry.status = 'completed'; entry.endedAt = now; entry.sessionExpiresAt = now; entry.sessionToken = null }
  }
  table.status = 'cleaning'
  table.sessionId = null
  table.cleanDoneAt = now + state.settings.cleaningMinutes * MIN
  return { table }
}

export function setTableStatus(state, { tableId, status }, now) {
  const table = findTable(state, tableId)
  if (['occupied', 'reserved'].includes(table.status)) throw new Error('Free the table through the queue / seating flow first')
  if (!['available', 'cleaning', 'blocked'].includes(status)) throw new Error('Invalid table status')
  table.status = status
  table.cleanDoneAt = status === 'cleaning' ? now + state.settings.cleaningMinutes * MIN : null
  return { table }
}

export function notifyEntry(state, { entryId, kind = 'reminder' }, now) {
  const entry = findEntry(state, entryId)
  const body = entry.status === 'called' ? `Reminder: table ${entry.tableId} is waiting for you.` : `${entry.id}, your turn is coming up. Please stay close to the entrance.`
  notify(state, { kind, body, entryId: entry.id }, now)
  entry.lastNotifiedAt = now
  return { entry }
}

export function extendGrace(state, { entryId }, now) {
  const entry = findEntry(state, entryId)
  if (entry.status !== 'called') throw new Error('Not waiting for arrival')
  entry.calledAt = (entry.calledAt || now) + 2 * MIN
  return { entry }
}

// ───────────────────────── orders ─────────────────────────

export function lineUnitPrice(menuItem, options = []) {
  return menuItem.price + options.reduce((s, o) => s + (o.price || 0), 0)
}

export function orderTotals(settings, lines, discount = 0) {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0)
  const off = Math.min(subtotal, Math.max(0, discount)) // a reward can never make the bill negative
  const tax = Math.round(((subtotal - off) * settings.gstPercent) / 100) // GST on the amount actually paid
  return { subtotal, discount: off, tax, total: subtotal - off + tax }
}

export function createOrder(state, { type, entryId, tableId, items, clientRequestId, note, rewardId }, now) {
  if (clientRequestId) {
    const dup = state.orders.find((o) => o.clientRequestId === clientRequestId && o.type === type && (type === 'preorder' ? o.queueEntryId === entryId : o.tableId === tableId && state.tables.some(t => t.id === tableId && t.sessionId === o.sessionId)))
    if (dup) return { order: dup, duplicate: true } // double tap / retry → same order
  }
  if (!Array.isArray(items) || !items.length) throw new Error('Your cart is empty')
  if (items.length > 30) throw new Error('Too many different dishes in one order')

  let entry = null
  let table = null
  let session = null
  if (type === 'preorder') {
    entry = findEntry(state, entryId)
    if (!['waiting', 'called', 'seated'].includes(entry.status) || (entry.status === 'seated' && !state.sessions.some((s) => s.id === entry.sessionId && s.status === 'active'))) throw new Error('This queue entry is no longer active')
  } else if (type === 'qr') {
    table = findTable(state, tableId)
    session = state.sessions.find((s) => s.id === table.sessionId && s.status === 'active')
    if (!session) throw new Error(`Table ${table.id} has no active seating session. Ask the host to seat you first.`)
  } else throw new Error('Unknown order type')

  const lines = items.map((line) => {
    const menu = state.menu.find((m) => m.id === line.menuItemId)
    if (!menu) throw new Error('A dish in your cart no longer exists')
    const qty = Number(line.qty)
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new Error(`Invalid quantity for ${menu.name}`)
    if (!isOrderable(menu) || (menu.stock != null && menu.stock < qty)) throw new Error(`${menu.name} is not available right now`)
    if (menu.portionsLeft != null && menu.portionsLeft < qty) throw new Error(`Only ${menu.portionsLeft} ${menu.name} left today`)
    const seenGroups = new Set()
    const options = (line.options || []).map((o) => {
      const group = (menu.options || []).find((g) => g.name === o.group)
      const choice = group?.choices.find((c) => c.label === o.label)
      if (!choice || seenGroups.has(o.group)) throw new Error('Invalid or duplicate customisation')
      seenGroups.add(o.group)
      return { group: group.name, label: choice.label, price: choice.price || 0 }
    })
    return {
      menu,
      qty,
      options,
      instructions: cleanText(line.instructions, 140),
      unitPrice: lineUnitPrice(menu, options),
    }
  })
  assertInStock(state, lines) // the whole cart together, shared ingredients included
  for (const { menu } of lines) {
    const quantity = lines.filter(l => l.menu.id === menu.id).reduce((n,l) => n + l.qty, 0)
    if (menu.stock != null && quantity > menu.stock) throw new Error(`${menu.name} is not available in that quantity`)
  }

  // Loyalty reward chosen at checkout: the points are only taken when the payment succeeds.
  const customerId = entry?.customerId || session?.customerId || null
  let reward = null
  if (rewardId) {
    const catalog = state.settings.loyalty?.rewards || []
    reward = catalog.find((r) => r.id === rewardId)
    const customer = state.customers.find((c) => c.id === customerId)
    if (!state.settings.loyalty?.enabled || !reward) throw new Error('That reward is not available')
    if (!customer || account(customer).points < reward.points) throw new Error('You do not have enough points for this reward')
  }
  const totals = orderTotals(state.settings, lines, reward ? reward.value : 0)

  const order = {
    id: nextId(state, 'order', 'O', 4),
    orderNo: '#' + (1000 + state.counters.order),
    clientRequestId: clientRequestId || null,
    type,
    queueEntryId: entry?.id || null,
    tableId: table?.id || entry?.tableId || null,
    sessionId: session?.id || entry?.sessionId || null,
    customerId,
    rewardId: reward?.id || null,
    rewardPoints: reward?.points || 0,
    partySize: entry?.partySize || session?.partySize || null,
    note: cleanText(note, 200),
    status: 'pending_payment',
    paymentStatus: 'pending',
    ...totals,
    createdAt: now,
  }
  state.orders.push(order)
  lines.forEach((l) => {
    state.orderItems.push({
      id: nextId(state, 'orderItem', 'OI', 5),
      orderId: order.id,
      menuItemId: l.menu.id,
      name: l.menu.name,
      emoji: l.menu.emoji,
      qty: l.qty,
      unitPrice: l.unitPrice,
      station: l.menu.station,
      options: l.options,
      instructions: l.instructions,
      status: 'pending',
    })
  })
  if (entry && type === 'preorder') entry.preorderOrderId = entry.preorderOrderId || order.id
  return { order }
}

// Part payments (paying an order in several goes) are switched off unless the caller passes allowPartial;
// the server sets it from MENUES_SPLIT_PAYMENTS and never takes it from the customer.
export function payOrder(state, { orderId, mode = 'demo', outcome = 'success', idempotencyKey, providerPaymentId, amount, allowPartial = false }, now) {
  const order = findOrder(state, orderId)
  if (order.status === 'cancelled' || ['refund_initiated', 'refunded'].includes(order.paymentStatus)) throw new Error('This order is closed')

  // Duplicate callbacks / double clicks must never charge or create tasks twice.
  if (idempotencyKey) {
    const dup = state.payments.find((p) => p.orderId === order.id && p.idempotencyKey === idempotencyKey)
    if (dup) return { payment: dup, order, duplicate: true }
  }
  if (order.paymentStatus === 'paid') {
    const paid = state.payments.find((p) => p.orderId === order.id && p.status === 'paid')
    return { payment: paid, order, duplicate: true }
  }

  const collected = state.payments.filter(p=>p.orderId===order.id && p.status==='paid').reduce((n,p)=>n+p.amount,0)
  const remaining = order.total-collected
  const charge = amount == null ? remaining : Number(amount)
  if (!Number.isSafeInteger(charge) || charge<=0 || charge>remaining) throw new Error('Invalid payment amount')
  if (charge < remaining && !allowPartial) throw new Error('Part payments are switched off. Please pay the full amount.')
  const payment = {
    id: nextId(state, 'payment', 'P', 5),
    orderId: order.id,
    amount: charge,
    currency: 'INR',
    mode, // 'demo' (simulated) or 'razorpay_test' (set by the server only, after it has checked the payment)
    status: outcome === 'success' ? 'paid' : 'failed',
    idempotencyKey: idempotencyKey || null,
    providerPaymentId: providerPaymentId || null,
    createdAt: now,
  }

  if (outcome !== 'success') {
    payment.failureReason = mode === 'razorpay_test' ? 'Payment declined (Razorpay test mode)' : 'Payment declined (simulated)'
    state.payments.push(payment)
    order.lastPaymentFailure = now
    if (order.queueEntryId) notify(state, { kind: 'payment_failed', entryId: order.queueEntryId, orderId: order.id, body: `Payment for order ${order.orderNo} failed. No money was taken. Please retry.` }, now)
    return { payment, order, failed: true }
  }

  // Re-check everything at payment time: a dish may have sold out in the meantime.
  const items = state.orderItems.filter((i) => i.orderId === order.id)
  if (items.some((i) => i.status === 'cancelled')) throw new Error('Recreate the order after removing cancelled items')
  for (const item of items) {
    const menu = state.menu.find((m) => m.id === item.menuItemId)
    if (!menu || !isOrderable(menu) || (menu.stock != null && menu.stock < item.qty)) {
      throw new Error(`${item.name} just became unavailable. Please remove it from your cart.`)
    }
  }
  assertInStock(state, items.map((i) => ({ menu: state.menu.find((m) => m.id === i.menuItemId), qty: i.qty })))
  for (const item of items) {
    const menu = state.menu.find(m => m.id === item.menuItemId)
    const quantity = items.filter(i => i.menuItemId === item.menuItemId).reduce((n,i) => n + i.qty, 0)
    if (menu.stock != null && quantity > menu.stock) throw new Error(`${menu.name} is not available in that quantity`)
  }
  const rewardCustomer = order.rewardPoints ? state.customers.find((c) => c.id === order.customerId) : null
  if (order.rewardPoints && (!rewardCustomer || account(rewardCustomer).points < order.rewardPoints)) throw new Error('Your points balance changed. Please remove the reward and try again.')
  let entry = null
  if (order.type === 'preorder') {
    entry = findEntry(state, order.queueEntryId)
    if (!['waiting', 'called', 'seated'].includes(entry.status) || (entry.status === 'seated' && !state.sessions.some(s => s.id === entry.sessionId && s.status === 'active'))) throw new Error('Your queue entry is no longer active')
  } else {
    const table = findTable(state, order.tableId)
    if (!table.sessionId || table.sessionId !== order.sessionId) throw new Error('Your table session has ended')
  }

  state.payments.push(payment)
  if (charge < remaining) { order.amountCollected = collected+charge; return {payment,order,remaining:remaining-charge,partial:true} }
  order.amountCollected = order.total
  order.paymentStatus = 'paid'
  order.paymentMode = mode
  order.paidAt = now
  order.status = 'confirmed'

  items.forEach((item) => {
    const menu = state.menu.find((m) => m.id === item.menuItemId)
    if (menu.stock != null) {
      menu.stock -= item.qty
      if (menu.stock <= 0) menu.available = false
    }
    item.status = 'queued'
    item.inventoryStatus = 'reserved'
    item.recipeSnapshot = structuredClone(menu.recipe || [])
  })
  applyOrderItems(state, items, -1, now, order.id, 'reservation') // raw materials are used up the moment the order is paid
  settleLoyalty(state, order, now)

  // Kitchen tasks: pre-orders are SCHEDULED for later, table orders go straight to the kitchen.
  const immediate = order.type === 'qr' || entry?.status === 'seated'
  items.forEach((item) => {
    const menu = state.menu.find((m) => m.id === item.menuItemId)
    state.tasks.push({
      id: nextId(state, 'task', 'KT', 5),
      orderId: order.id,
      orderItemId: item.id,
      itemName: item.name,
      emoji: item.emoji,
      qty: item.qty,
      station: item.station,
      durationMin: itemDuration(menu, item.qty, now),
      status: immediate ? 'received' : 'scheduled',
      priority: 'normal',
      override: false,
      instructions: item.instructions,
      options: item.options.map((o) => o.label).join(', '),
      createdAt: now,
      scheduledStart: now,
      delayMin: 0,
      tableId: order.tableId,
      token: order.queueEntryId,
    })
  })

  if (!immediate) {
    order.expectedSeatAt = expectedSeatAtForEntry(state, entry, now)
    schedulePreorderTasks(state, order.id, order.expectedSeatAt, now)
  } else if (order.type === 'preorder') {
    order.clockStartAt = now
  } else {
    order.clockStartAt = now
  }
  syncOrderStatus(state, order.id, now)

  if (order.queueEntryId) {
    notify(state, { kind: 'order_confirmed', entryId: order.queueEntryId, orderId: order.id, body: `Order ${order.orderNo} confirmed (test payment). We will time it so your food is ready when you sit down.` }, now)
  }
  return { payment, order }
}

// Customer removes a dish before the kitchen has started it.
export function cancelOrderItem(state, { orderItemId }, now) {
  const item = state.orderItems.find((i) => i.id === orderItemId)
  if (!item) throw new Error('Item not found')
  const order = findOrder(state, item.orderId)
  const task = state.tasks.find((t) => t.orderItemId === item.id)
  if (item.status === 'cancelled') return { order }
  if (order.paymentStatus === 'paid' && task && !['scheduled', 'received'].includes(task.status)) {
    throw new Error('The kitchen has already started this dish')
  }
  if (item.status === 'cancelled') return { order }
  item.status = 'cancelled'
  if (task) task.status = 'cancelled'
  if (order.paymentStatus === 'paid') {
    item.refunded = true
    refundItem(state, order, item.unitPrice * item.qty, now)
    const menu = state.menu.find((m) => m.id === item.menuItemId)
    if (menu && menu.stock != null) menu.stock += item.qty
    applyOrderItems(state, [item], +1, now, order.id, 'reservation_release')
    item.inventoryStatus = 'released'
  }
  syncOrderStatus(state, order.id, now)
  const stillLive = state.orderItems.some((i) => i.orderId === order.id && i.status !== 'cancelled')
  if (!stillLive) {
    order.status = 'cancelled'
    order.cancelReason = 'All items removed'
  }
  return { order }
}

function rescheduleEntryOrders(state, entry, now, force) {
  state.orders
    .filter((o) => o.queueEntryId === entry.id && o.paymentStatus === 'paid' && !['cancelled', 'served'].includes(o.status))
    .forEach((o) => {
      const seatAt = expectedSeatAtForEntry(state, entry, now)
      if (force || Math.abs(seatAt - (o.expectedSeatAt || 0)) >= MIN) {
        o.expectedSeatAt = seatAt
        schedulePreorderTasks(state, o.id, seatAt, now)
      }
    })
}

// ───────────────────────── kitchen ─────────────────────────

export function setTaskStatus(state, { taskId, status }, now) {
  const task = findTask(state, taskId)
  const order = findOrder(state, task.orderId)
  const flow = { scheduled: ['preparing', 'cancelled'], received: ['preparing', 'cancelled'], preparing: ['ready', 'cancelled'], ready: ['served'], served: [], cancelled: [] }
  if (!flow[task.status].includes(status)) throw new Error(`Cannot move a dish from ${task.status} to ${status}`)
  const item = state.orderItems.find((i) => i.id === task.orderItemId)

  if (status === 'preparing') {
    if (task.status === 'scheduled') task.override = true // started early by kitchen staff
    task.startedAt = now
    if (item) {
      item.startedAt = now
      item.inventoryStatus = 'consumed'
      item.inventoryConsumedAt = now
    }
  }
  if (status === 'ready') {
    task.readyAt = now
    if (item) {
      item.actualPrepMin = Math.round(((now - (task.startedAt || now)) / MIN) * 10) / 10
      item.readyAt = now
    }
  }
  if (status === 'served') {
    if (!state.sessions.some((s) => s.id === order.sessionId && s.status === 'active')) throw new Error('Seat the customer before serving')
    task.servedAt = now
    if (item) item.servedAt = now
    if (!order.firstServedAt) order.firstServedAt = now
  }
  if (status === 'cancelled' && item) {
    if (order.paymentStatus === 'paid' && !item.refunded && ['scheduled', 'received'].includes(task.status)) {
      const menu = state.menu.find((m) => m.id === item.menuItemId)
      if (menu && menu.stock != null) menu.stock += item.qty
      applyOrderItems(state, [item], +1, now, order.id, 'reservation_release')
      item.inventoryStatus = 'released'
    } else if (item.inventoryStatus === 'consumed') {
      item.inventoryStatus = 'wasted'
      item.wastedAt = now
    }
    item.status = 'cancelled'
    if (order.paymentStatus === 'paid' && !item.refunded) {
      item.refunded = true
      refundItem(state, order, item.unitPrice * item.qty, now)
    }
  }
  task.status = status
  if (item && status !== 'cancelled') item.status = status
  syncOrderStatus(state, order.id, now)
  return { task }
}

export function delayTask(state, { taskId, minutes = 5 }, now) {
  const task = findTask(state, taskId)
  const m = Math.max(1, Math.min(30, Number(minutes) || 5))
  if (task.status === 'scheduled') {
    task.scheduledStart += m * MIN
    task.estReady = (task.estReady || task.scheduledStart) + m * MIN
    task.override = true // manual override: the scheduler leaves this dish alone from now on
  } else if (task.status === 'preparing') {
    task.durationMin += m
  } else throw new Error('Only scheduled or cooking dishes can be delayed')
  task.delayMin = (task.delayMin || 0) + m
  task.delayNote = `Kitchen delay +${m} min`
  return { task, minutes: m }
}

export function setTaskPriority(state, { taskId, priority }, now) {
  const task = findTask(state, taskId)
  task.priority = priority === 'high' ? 'high' : 'normal'
  return { task }
}

export function startTaskNow(state, { taskId }, now) {
  return setTaskStatus(state, { taskId, status: 'preparing' }, now)
}

// Ingredient ran out: cancel this dish, refund it, hide it from the menu, tell the customer.
export function reportUnavailable(state, { taskId }, now) {
  const task = findTask(state, taskId)
  const item = state.orderItems.find((i) => i.id === task.orderItemId)
  const menu = state.menu.find((m) => m.id === item?.menuItemId)
  if (menu) {
    menu.available = false
    menu.stock = 0
  }
  setTaskStatus(state, { taskId, status: 'cancelled' }, now)
  const order = findOrder(state, task.orderId)
  if (order.queueEntryId) notify(state, { kind: 'item_unavailable', entryId: order.queueEntryId, orderId: order.id, body: `Sorry, ${task.itemName} is unavailable. It has been removed from order ${order.orderNo} and refunded (test).` }, now)
  return { task }
}

// ───────────────────────── loyalty ─────────────────────────

// After a successful payment: spend the reward points, earn new ones, count the visit.
export function settleLoyalty(state, order, now) {
  const loyalty = state.settings.loyalty
  const customer = state.customers.find((c) => c.id === order.customerId)
  if (!loyalty?.enabled || !customer) return
  account(customer)
  if (order.rewardPoints) addPoints(state, customer, -order.rewardPoints, 'redeem', now, { orderId: order.id, note: `Reward: ₹${order.discount} off` })
  const earned = pointsForSpend(state.settings, customer, order.subtotal - (order.discount || 0)) // uses the tier as it was before this order
  if (earned > 0) {
    addPoints(state, customer, earned, 'earn', now, { orderId: order.id, note: `Order ${order.orderNo}` })
    order.pointsEarned = earned
  }
  customer.totalSpend += order.total
  const visitKey = order.queueEntryId || order.sessionId || order.id
  if (customer.lastVisitKey !== visitKey) {
    customer.visits += 1
    customer.lastVisitKey = visitKey
  }
  customer.lastVisitAt = now
}

// A customer reads their own balance with their personal link. Read-only.
export function myLoyalty(state, { session }, now) {
  const entry = state.queue.find((q) => q.sessionToken && session && q.sessionToken === session)
  if (!entry || (entry.sessionExpiresAt && entry.sessionExpiresAt < now)) throw new Error('This link is not valid')
  const customer = state.customers.find((c) => c.id === entry.customerId)
  if (!customer) throw new Error('No rewards account found')
  return { account: publicAccount(state, customer) }
}

export function zoneNames(state) {
  const fromLayout = (state.layout?.zones || []).map((z) => z.name)
  return fromLayout.length ? fromLayout : [...new Set(state.tables.map((t) => t.zone))]
}

// ───────────────────────── admin ─────────────────────────

export function upsertMenuItem(state, { item }, now) {
  const name = cleanText(item.name, 60)
  if (!name) throw new Error('Dish name is required')
  const price = Number(item.price)
  const prepMin = Number(item.prepMin)
  if (!(price >= 0) || !(prepMin >= 1)) throw new Error('Price and preparation time must be valid numbers')
  if (!state.stations.some((s) => s.id === item.station)) throw new Error('Choose a kitchen station')
  const clean = {
    ...item,
    name,
    description: cleanText(item.description, 160),
    price,
    prepMin,
    complexity: Math.min(5, Math.max(1, Number(item.complexity) || 2)),
    stock: item.stock === '' || item.stock == null ? null : Number(item.stock),
    available: item.available !== false,
    recipe: cleanRecipe(state, item.recipe),
  }
  if (!state.categories.some((c) => c.id === clean.categoryId)) throw new Error('Choose a category')
  const idx = state.menu.findIndex((m) => m.id === item.id)
  if (idx >= 0) state.menu[idx] = { ...state.menu[idx], ...clean }
  else state.menu.push({ ...clean, id: 'M' + pad(nextCounter(state, 'menu'), 3), emoji: clean.emoji || '🍽️', options: clean.options || [] })
  refreshPortions(state)
  return {}
}

// Recipe lines: only real ingredients, positive quantities, one line per ingredient.
function cleanRecipe(state, recipe = []) {
  const out = []
  for (const r of recipe) {
    if (!state.ingredients.some((i) => i.id === r.ingredientId)) throw new Error('A recipe uses an ingredient that does not exist')
    const qty = Number(r.qty)
    if (!(qty > 0) || qty > 1000) throw new Error('Recipe quantities must be greater than zero')
    if (out.some((o) => o.ingredientId === r.ingredientId)) throw new Error('An ingredient appears twice in the recipe')
    out.push({ ingredientId: r.ingredientId, qty })
  }
  return out
}

function nextCounter(state, key) {
  state.counters[key] = (state.counters[key] || 0) + 1
  return state.counters[key]
}

export function deleteMenuItem(state, { id }, now) {
  const inUse = state.tasks.some((t) => ['scheduled', 'received', 'preparing'].includes(t.status) && state.orderItems.find((i) => i.id === t.orderItemId)?.menuItemId === id)
  if (inUse) throw new Error('This dish is in active orders. Mark it unavailable instead.')
  state.menu = state.menu.filter((m) => m.id !== id)
  return {}
}

export function setAvailability(state, { id, available }, now) {
  const m = state.menu.find((x) => x.id === id)
  if (!m) throw new Error('Dish not found')
  m.available = !!available
  if (available && m.stock === 0) m.stock = null
  return {}
}

export function upsertTable(state, { table }, now) {
  const id = cleanText(table.id, 6).toUpperCase()
  const capacity = Number(table.capacity)
  if (!/^T\d{2,3}$/.test(id)) throw new Error('Table id must look like T11')
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) throw new Error('Capacity must be 1–20')
  const existing = state.tables.find((t) => t.id === id)
  if (existing) {
    existing.capacity = capacity
    existing.zone = table.zone || existing.zone
  } else state.tables.push({ id, capacity, zone: table.zone || zoneNames(state)[0], shape: 'square', x: 20, y: 20, w: 70, h: 70, status: 'available', sessionId: null, heldFor: null }) // placed top-left; drag it into position in Floor plan
  return {}
}

export function deleteTable(state, { id }, now) {
  const t = findTable(state, id)
  if (t.status !== 'available') throw new Error('Only an available table can be removed')
  if ((state.reservations || []).some(r => r.tableId === id && ['confirmed','arrived'].includes(r.status))) throw new Error('Cancel active reservations before removing this table')
  state.tables = state.tables.filter((x) => x.id !== id)
  return {}
}

export function updateSettings(state, { patch }, now) {
  const next = { ...patch }
  if ('kioskPin' in next && !/^\d{4,8}$/.test(String(next.kioskPin))) throw new Error('Kiosk PIN must be 4–8 digits')
  if ('publicBaseUrl' in next) {
    const u = String(next.publicBaseUrl || '').trim().replace(/\/+$/, '')
    if (u && !/^https?:\/\/[^\s/]+(:\d+)?(\/[^\s]*)?$/i.test(u)) throw new Error('Public base URL must start with http:// or https://')
    next.publicBaseUrl = u
  }
  if ('sessionHours' in next) {
    const h = Number(next.sessionHours)
    if (!Number.isFinite(h) || h < 1 || h > 72) throw new Error('Link lifetime must be 1–72 hours')
    next.sessionHours = h
  }
  state.settings = { ...state.settings, ...next }
  return {}
}

export function updateStation(state, { id, chefs }, now) {
  const st = state.stations.find((s) => s.id === id)
  const n = Number(chefs)
  if (!st || !Number.isInteger(n) || n < 1 || n > 8) throw new Error('Chefs must be 1–8')
  st.chefs = n
  return {}
}

// ───────────────────────── housekeeping (runs on every change and every few seconds) ─────────────────────────

export function housekeeping(state, now) {
  let changed = false

  // Prep-time model: learn from finished dishes. Retrain once 25 new ones have piled up.
  if (!state.ml || newSamplesSince(state, state.ml) >= 25) {
    const model = trainPrepModel(state, now)
    if (model) {
      state.ml = model
      changed = true
    }
  }
  setPrepModel(state.settings.useAiTimings === false ? null : state.ml || null)

  for (const r of state.reservations || []) {
    if (r.status === 'confirmed' && now > r.startsAt + 15 * MIN) { r.status = 'no_show'; r.noShowAt = now; changed = true }
  }

  // Cleaning finished → table available again.
  state.tables.forEach((t) => {
    if (t.status === 'cleaning' && t.cleanDoneAt && t.cleanDoneAt <= now) {
      t.status = 'available'
      t.cleanDoneAt = null
      changed = true
    }
  })

  // Called group did not show up within the grace period → no-show.
  state.queue
    .filter((q) => q.status === 'called')
    .forEach((q) => {
      const grace = state.settings.graceMinutes * (q.ackAt ? 2 : 1)
      if (state.settings.autoNoShow && now - q.calledAt > grace * MIN) {
        cancelEntry(state, { entryId: q.id, by: 'system', reason: 'No response to seating notification' }, now)
        changed = true
      }
    })

  // Scheduled pre-order dishes whose start time has arrived go to the kitchen.
  state.tasks.forEach((t) => {
    if (t.status === 'scheduled' && t.scheduledStart <= now) {
      t.status = 'received'
      changed = true
      syncOrderStatus(state, t.orderId, now)
    }
  })

  // The seating prediction moved (someone left early / late) → recalculate pre-order schedules.
  state.queue
    .filter((q) => ACTIVE_ENTRY.includes(q.status) && q.preorderOrderId)
    .forEach((q) => {
      state.orders
        .filter((o) => o.queueEntryId === q.id && o.paymentStatus === 'paid' && !['cancelled', 'served'].includes(o.status))
        .forEach((o) => {
          if (!state.tasks.some((t) => t.orderId === o.id && t.status === 'scheduled' && !t.override)) return
          const seatAt = expectedSeatAtForEntry(state, q, now)
          if (Math.abs(seatAt - (o.expectedSeatAt || 0)) >= MIN) {
            o.expectedSeatAt = seatAt
            schedulePreorderTasks(state, o.id, seatAt, now)
            o.rescheduledAt = now
            changed = true
          }
        })
    })

  return changed
}

// Staff-managed advance bookings, with explicit table and time window.
export function createReservation(state, { phone, name, partySize, tableId, startsAt, durationMinutes = 90 }, now) {
  const table = findTable(state, tableId)
  const party = Number(partySize), start = Number(startsAt), duration = Number(durationMinutes)
  if (!isValidPhone(phone)) throw new Error('Enter a valid mobile number')
  if (!Number.isInteger(party) || party < 1 || party > table.capacity) throw new Error('Party exceeds table capacity')
  if (!Number.isFinite(start) || start < now || start > now + 90 * 1440 * MIN) throw new Error('Choose a future time within 90 days')
  if (!Number.isInteger(duration) || duration < 30 || duration > 240) throw new Error('Duration must be 30–240 minutes')
  const end = start + duration * MIN
  const reservations = state.reservations ||= []
  if (reservations.some(r => r.tableId === tableId && ['confirmed','arrived'].includes(r.status) && r.startsAt < end && start < r.endsAt)) throw new Error('Table already booked for this time')
  const reservation = { id: nextId(state, 'reservation', 'R', 5), phone: normalizePhone(phone), name: cleanText(name, 40), partySize: party, tableId, startsAt: start, endsAt: end, status: 'confirmed', createdAt: now }
  reservations.push(reservation)
  return { reservation }
}
export function cancelReservation(state, { reservationId }, now) {
  const reservation = (state.reservations || []).find(r => r.id === reservationId)
  if (!reservation || reservation.status !== 'confirmed') throw new Error('Only confirmed reservations can be cancelled')
  reservation.status = 'cancelled'
  reservation.cancelledAt = now
  return { reservation }
}

export function checkInReservation(state, { reservationId }, now) {
  const r = (state.reservations || []).find(x => x.id === reservationId)
  if (!r || r.status !== 'confirmed') throw new Error('Reservation is not confirmed')
  if (now < r.startsAt - 15 * MIN || now > r.startsAt + 15 * MIN) throw new Error('Check in within 15 minutes of reservation time')
  const table = findTable(state, r.tableId)
  if (table.status !== 'available') throw new Error('Reserved table is not yet available')
  // Suppress automatic allocation while registering this guest; explicitly allocate the booked table.
  const joined = joinQueue(state, { phone: r.phone, name: r.name, partySize: r.partySize, source: 'reservation', reservationId: r.id }, now)
  joined.entry.reservationId = r.id
  allocateTable(state, { entryId: joined.entry.id, tableId: r.tableId }, now)
  const seated = seatEntry(state, { entryId: joined.entry.id }, now)
  r.status = 'arrived'
  r.arrivedAt = now
  r.sessionId = seated.session.id
  return { reservation: r, entry: joined.entry, ...seated }
}

export function assignWaiter(state, { tableId, waiterName }, now) {
  const table = findTable(state, tableId)
  const session = state.sessions.find(s => s.id === table.sessionId && s.status === 'active')
  if (!session) throw new Error('Seat guests before assigning a waiter')
  const name = cleanText(waiterName, 40)
  if (!name) throw new Error('Enter a waiter name')
  const waiter = (state.waiters || []).find(w => w.name === name)
  if (waiter && !waiter.available) throw new Error('Waiter is off duty')
  session.waiterId = waiter?.id || null
  session.waiterName = name
  session.waiterAssignedAt = now
  return { session }
}

export function saveWaiter(state, { waiterId, name, available = true }, now) {
  const roster = state.waiters ||= []
  const label = cleanText(name, 40)
  if (!label) throw new Error('Enter a waiter name')
  const existing = waiterId ? roster.find(w => w.id === waiterId) : null
  if (waiterId && !existing) throw new Error('Waiter not found')
  if (roster.some(w => w.id !== waiterId && w.name.toLowerCase() === label.toLowerCase())) throw new Error('Waiter already exists')
  const waiter = existing || { id: nextId(state, 'waiter', 'W', 4), createdAt: now }
  Object.assign(waiter, { name: label, available: available === true })
  if (!existing) roster.push(waiter)
  return { waiter }
}
export function autoAssignWaiter(state, { tableId }, now) {
  const roster = (state.waiters || []).filter(w => w.available)
  const load = w => state.sessions.filter(s => s.status === 'active' && (s.waiterId === w.id || (!s.waiterId && s.waiterName === w.name))).reduce((n,s) => n + s.partySize, 0)
  roster.sort((a,b) => load(a)-load(b) || a.id.localeCompare(b.id))
  if (!roster.length) throw new Error('No available waiters')
  return assignWaiter(state, { tableId, waiterName: roster[0].name }, now)
}

export function requestService(state, { tableId, kind }, now) {
  const table = findTable(state, tableId)
  const session = state.sessions.find(s => s.id === table.sessionId && s.status === 'active')
  if (!session) throw new Error('No active dining session')
  if (!['water','assistance','bill'].includes(kind)) throw new Error('Invalid service request')
  const requests = state.serviceRequests ||= []
  const existing = requests.find(r => r.sessionId === session.id && r.kind === kind && r.status === 'open')
  if (existing) return { request: existing }
  const request = { id: nextId(state,'serviceRequest','SR',5), sessionId:session.id, tableId:table.id, kind, status:'open', createdAt:now }
  requests.push(request)
  return { request }
}
export function resolveService(state, { requestId }, now) {
  const request = (state.serviceRequests || []).find(r => r.id === requestId)
  if (!request || request.status !== 'open') throw new Error('No open service request')
  request.status = 'resolved'
  request.resolvedAt = now
  return { request }
}

export function diningBill(state, { tableId }) {
  const table = findTable(state, tableId)
  const session = state.sessions.find(s => s.id === table.sessionId && s.status === 'active')
  if (!session) throw new Error('No active dining session')
  const orders = state.orders.filter(o => o.sessionId === session.id)
  const lines = orders.map(o => ({ orderId:o.id, orderNo:o.orderNo, total:o.total, refunded:o.refundedAmount || 0, paymentStatus:o.paymentStatus, status:o.status }))
  const partial = orders.filter(o=>o.paymentStatus==='pending').reduce((n,o)=>n+(o.amountCollected||0),0)
  const paid = partial + lines.filter(o => ['paid','refunded','partially_refunded','refund_initiated'].includes(o.paymentStatus)).reduce((n,o) => n + Math.max(0,o.total-o.refunded),0)
  const pending = lines.filter(o => o.paymentStatus === 'pending' && o.status !== 'cancelled').reduce((n,o) => n+o.total,0)-partial
  return { bill:{ sessionId:session.id, tableId, lines, paid, pending, total:paid+pending } }
}

export function submitFeedback(state,{tableId,rating,comment},now) {
  const table = findTable(state,tableId)
  const session = state.sessions.find(s=>s.id===table.sessionId && s.status==='active')
  if (!session) throw new Error('No active dining session')
  if (!Number.isInteger(rating) || rating<1 || rating>5) throw new Error('Rating must be 1–5')
  const feedback = state.feedback ||= []
  if (feedback.some(f=>f.sessionId===session.id)) throw new Error('Feedback already submitted')
  const record={id:nextId(state,'feedback','FB',5),sessionId:session.id,rating,comment:cleanText(comment||'',500),createdAt:now,status:rating<=2?'review':'closed'}
  feedback.push(record)
  return {feedback:record}
}
export const ACTIONS = {
  submitFeedback,
  diningBill,
  requestService,
  resolveService,
  saveWaiter,
  autoAssignWaiter,
  assignWaiter,
  checkInReservation,
  createReservation,
  cancelReservation,
  joinQueue,
  cancelEntry,
  updateEntry,
  allocateTable,
  releaseTable,
  openSession,
  renewSession,
  ackCall,
  seatEntry,
  seatWalkIn,
  endSession,
  setTableStatus,
  notifyEntry,
  extendGrace,
  createOrder,
  payOrder,
  cancelOrderItem,
  setTaskStatus,
  delayTask,
  setTaskPriority,
  startTaskNow,
  reportUnavailable,
  upsertMenuItem,
  deleteMenuItem,
  setAvailability,
  upsertTable,
  deleteTable,
  updateSettings,
  updateStation,
  myLoyalty,
  ...ADMIN_ACTIONS_IMPL,
}

// Re-exported for the UI.
export { computeKitchenPlan, findSlot, refreshPortions, DEFAULT_LOYALTY }
