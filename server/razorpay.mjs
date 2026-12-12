// Razorpay in TEST MODE. No real money can move: any key that is not a test key (rzp_test_…) stops the server.
//
// The browser is never trusted about money. A payment counts only after two checks here on the server:
//   1. the signature Razorpay gives the browser matches our secret key, and
//   2. Razorpay itself says the payment was captured, for this order, in rupees and for the exact amount.
// Amounts are in paise on Razorpay's side (₹1 = 100) and in whole rupees in Menues.
import crypto from 'node:crypto'

const ID = /^[A-Za-z0-9_]{6,60}$/ // ids go into a web address, so nothing else is accepted

export function createRazorpay({ keyId = '', keySecret = '', baseUrl = 'https://api.razorpay.com/v1', timeoutMs = 15_000, fetchImpl = globalThis.fetch } = {}) {
  if (!keyId && !keySecret) return { enabled: false }
  if (!keyId || !keySecret) throw new Error('Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or neither')
  if (!keyId.startsWith('rzp_test_')) throw new Error('Only Razorpay test keys (rzp_test_...) are allowed')

  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64')

  async function call(method, path, body) {
    let res
    try {
      res = await fetchImpl(baseUrl + path, {
        method,
        headers: { Authorization: auth, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      throw new Error('Razorpay did not answer. Please try again.')
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      console.warn(`Razorpay ${method} ${path.split('/')[1]}: HTTP ${res.status} ${data.error?.code || ''}`) // never the keys or the full reply
      throw new Error(res.status === 401 ? 'Razorpay refused the restaurant’s test keys.' : 'Razorpay could not process this. Please try again.')
    }
    return data
  }

  const checkId = (id) => {
    if (typeof id !== 'string' || !ID.test(id)) throw new Error('Invalid payment reference')
    return id
  }

  return {
    enabled: true,
    keyId, // public by design: Razorpay's payment window needs it
    createOrder: ({ amount, receipt }) => call('POST', '/orders', { amount: amount * 100, currency: 'INR', receipt }),
    payment: async (id) => call('GET', `/payments/${checkId(id)}`),
    orderPayments: async (id) => (await call('GET', `/orders/${checkId(id)}/payments`)).items || [],
    capture: async (p) => call('POST', `/payments/${checkId(p.id)}/capture`, { amount: p.amount, currency: p.currency }),
    refund: async (id) => call('POST', `/payments/${checkId(id)}/refund`, {}),
    // Razorpay signs "<order id>|<payment id>" with our secret. Always pass OUR stored order id, not the browser's.
    validSignature(orderId, paymentId, signature) {
      const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest()
      const given = Buffer.from(/^[0-9a-f]{64}$/i.test(signature || '') ? signature : '', 'hex')
      return given.length === expected.length && crypto.timingSafeEqual(given, expected)
    },
  }
}
