import { createServer, type IncomingMessage, type Server } from 'http'
import type { AddressInfo } from 'net'
import Stripe from 'stripe'

// A Stripe that lives in the test: the few answers the app reads, in the shape of the documentation
// (docs.stripe.com/api, version 2026-12-16.endive). No request ever leaves the machine.
interface Refund {
  id: string
  object: 'refund'
  amount: number
  status: string
  pending_reason?: string
  failure_reason?: string
}

interface Payment {
  id: string
  status: string
  amount: number
  currency: string
  metadata: Record<string, string>
  email: string
  billing: string | null
  card: string
  // How the bank decided, or 'needs_response' while it has not; null without a dispute.
  dispute: string | null
  refunds: Refund[]
}

export interface StandInSession {
  id: string
  fields: Record<string, string>
  payment: string | null
}

export interface Card {
  email?: string
  billing?: string | null
  card?: string
  status?: string
}

const read = async (req: IncomingMessage): Promise<Record<string, string>> => {
  let text = ''
  for await (const chunk of req) text += String(chunk)
  return Object.fromEntries(new URLSearchParams(text))
}

export class StripeStandIn {
  readonly sessions = new Map<string, StandInSession>()
  readonly payments = new Map<string, Payment>()
  readonly returns: { payment: string; key: string }[] = []
  // What the next refunds get: money out at once, waiting for balance, or refused.
  refundAnswer: 'succeeded' | 'pending' | 'refused' = 'succeeded'
  private server: Server | null = null
  private count = 0

  constructor(private readonly secret: string) {}

  async start(port = 0): Promise<string> {
    this.server = createServer((req, res) => {
      void this.answer(req).then(({ status, body, location }) => {
        res.writeHead(status, { 'content-type': 'application/json', ...(location && { location }) }).end(JSON.stringify(body))
      })
    })
    await new Promise<void>((done) => this.server!.listen(port, '127.0.0.1', done))
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections()
    await new Promise((done) => this.server?.close(done))
  }

  // The buyer fills in the card on the page.
  pay(sessionId: string, { email, billing = 'US', card = 'US', status = 'succeeded' }: Card = {}): string {
    const session = this.sessions.get(sessionId)
    if (!session) throw new Error(`No session ${sessionId}`)
    const { fields } = session
    const id = `pi_test_${++this.count}`
    const metadata = Object.fromEntries(
      Object.entries(fields).flatMap(([name, value]) => {
        const key = /^payment_intent_data\[metadata\]\[(\w+)\]$/.exec(name)?.[1]
        return key ? [[key, value]] : []
      }),
    )
    this.payments.set(id, {
      id,
      status,
      amount: Number(fields['line_items[0][price_data][unit_amount]']),
      currency: fields['line_items[0][price_data][currency]'],
      metadata,
      email: email ?? fields.customer_email ?? 'buyer@example.com',
      billing,
      card,
      dispute: null,
      refunds: [],
    })
    session.payment = id
    return id
  }

  // The refund button of Stripe's own page.
  refundByHand(paymentId: string, amount = this.payments.get(paymentId)!.amount): void {
    this.payments.get(paymentId)!.refunds.unshift({ id: `re_${++this.count}`, object: 'refund', amount, status: 'succeeded' })
  }

  // The body and the signature of a notice, as Stripe makes them.
  notice(type: string, paymentId: string | null, { secret = this.secret, timestamp }: { secret?: string; timestamp?: number } = {}) {
    const body = JSON.stringify({ id: `evt_${++this.count}`, object: 'event', type, livemode: false, data: { object: { id: 'any', payment_intent: paymentId } } })
    return { body, signature: Stripe.webhooks.generateTestHeaderString({ payload: body, secret, timestamp }) }
  }

  private async answer(req: IncomingMessage): Promise<{ status: number; body: unknown; location?: string }> {
    const { pathname } = new URL(req.url ?? '/', 'http://stand-in')
    const [, , resource, a, b] = pathname.split('/')
    const missing = { status: 404, body: { error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such object.' } } }

    if (req.method === 'POST' && resource === 'checkout') {
      const id = `cs_test_${String(++this.count).padStart(24, '0')}`
      const fields = await read(req)
      this.sessions.set(id, { id, fields, payment: null })
      return { status: 200, body: { id, object: 'checkout.session', url: `http://${req.headers.host}/pay/${id}` } }
    }
    if (resource === 'checkout') {
      const session = this.sessions.get(b)
      return session ? { status: 200, body: { id: session.id, object: 'checkout.session', payment_intent: session.payment } } : missing
    }
    if (resource === 'payment_intents') {
      const payment = this.payments.get(a)
      return payment ? { status: 200, body: this.intent(payment) } : missing
    }
    if (resource === 'disputes') {
      const charge = new URL(req.url ?? '/', 'http://stand-in').searchParams.get('charge')
      const payment = this.payments.get(charge?.replace(/^ch_/, '') ?? '')
      const data = payment?.dispute ? [{ id: `du_${payment.id}`, object: 'dispute', status: payment.dispute }] : []
      return { status: 200, body: { object: 'list', url: '/v1/disputes', has_more: false, data } }
    }
    if (req.method === 'POST' && resource === 'refunds') return this.refund((await read(req)).payment_intent, String(req.headers['idempotency-key']))
    return missing
  }

  private refund(paymentId: string, key: string): { status: number; body: unknown } {
    this.returns.push({ payment: paymentId, key })
    const payment = this.payments.get(paymentId)!
    const refused = (code: string) => ({ status: 400, body: { error: { type: 'invalid_request_error', code, message: 'Refused.' } } })
    if (this.refundAnswer === 'refused') return refused('balance_insufficient')
    if (payment.refunds.some(({ status }) => status !== 'failed')) return refused('charge_already_refunded')
    const refund: Refund = { id: `re_${++this.count}`, object: 'refund', amount: payment.amount, status: this.refundAnswer }
    if (refund.status === 'pending') refund.pending_reason = 'insufficient_funds'
    payment.refunds.unshift(refund)
    return { status: 200, body: refund }
  }

  private intent({ id, status, amount, currency, metadata, email, billing, card, dispute, refunds }: Payment) {
    const paid = status === 'succeeded'
    return {
      id,
      object: 'payment_intent',
      status,
      amount,
      amount_received: paid ? amount : 0,
      currency,
      created: 1_798_200_000,
      metadata,
      latest_charge: {
        id: `ch_${id}`,
        object: 'charge',
        created: 1_798_200_000,
        disputed: dispute !== null,
        billing_details: { email, address: { country: billing } },
        payment_method_details: { type: 'card', card: { country: card } },
        refunds: { object: 'list', data: refunds },
      },
    }
  }
}
