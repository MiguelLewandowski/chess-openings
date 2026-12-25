import { Injectable } from '@nestjs/common'
import {
  CheckoutRefusedError,
  DEFAULT_LANGUAGE,
  parseLanguage,
  type CoursePayment,
  type ICheckoutGateway,
  type Language,
  type MoneyReturn,
  type NewCheckout,
  type RawNotice,
} from '@chess-openings/domain'
import Stripe from 'stripe'
import { getStripeAccount, getStripeWebhookSecret } from '../../common/env'

// The shortest a page may live is 30 minutes: the price on it is today's.
const PAGE_MINUTES = 31
const LOCALES: Record<Language, 'pt-BR' | 'en' | 'es'> = { pt: 'pt-BR', en: 'en', es: 'es' }

// What moves a purchase. All of them only say which payment to read again.
const NOTICES: ReadonlySet<string> = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.closed',
  // A dispute lost and, much later, won: it was closed already.
  'charge.dispute.funds_reinstated',
  'refund.created',
  'refund.updated',
  'refund.failed',
])

export type StripeNotice = { kind: 'off' } | { kind: 'forged' } | { kind: 'ignored' } | { kind: 'payment'; paymentId: string }

const idOf = (value: unknown): string | null => {
  if (typeof value === 'string') return value
  const id = typeof value === 'object' && value !== null ? (value as { id?: unknown }).id : null
  return typeof id === 'string' ? id : null
}

const isMissing = (error: unknown): boolean => error instanceof Stripe.errors.StripeError && error.code === 'resource_missing'

// Disputes the bank decided for the house: won, or a question that never became a dispute.
const FOR_THE_HOUSE: ReadonlySet<string> = new Set(['won', 'warning_closed'])

// Whether the whole amount is going back. A refund is not money returned until it says "succeeded":
// without balance it waits up to 45 days and then fails (docs.stripe.com/refunds).
export function moneyReturnOf(paid: number, refunds: readonly Pick<Stripe.Refund, 'amount' | 'status' | 'failure_reason' | 'pending_reason'>[]): MoneyReturn | null {
  const lost = refunds.filter(({ status }) => status === 'failed' || status === 'canceled')
  const alive = refunds.filter((refund) => !lost.includes(refund))
  const sum = (list: typeof refunds) => list.reduce((total, { amount }) => total + amount, 0)
  if (sum(alive) >= paid) {
    const waiting = alive.find(({ status }) => status !== 'succeeded')
    if (!waiting) return { state: 'DONE', problem: null }
    const held = waiting.pending_reason === 'insufficient_funds' || waiting.status === 'requires_action'
    return { state: 'PENDING', problem: held ? (waiting.pending_reason ?? waiting.status) : null }
  }
  if (lost.length > 0 && sum(refunds) >= paid) return { state: 'FAILED', problem: lost[0].failure_reason ?? lost[0].status }
  return null
}

// The buyer pays on Stripe's own page (Checkout), so no card number ever reaches the house.
@Injectable()
export class StripeCheckoutGateway implements ICheckoutGateway {
  private client: { key: string; stripe: Stripe } | null = null

  private get stripe(): Stripe {
    const account = getStripeAccount()
    if (!account) throw new Error('Stripe is not set up here.')
    if (this.client?.key !== account.key) {
      const api = account.apiUrl ? new URL(account.apiUrl) : null
      const stripe = new Stripe(account.key, {
        timeout: 10_000,
        maxNetworkRetries: 2,
        telemetry: false,
        ...(api && { host: api.hostname, port: api.port, protocol: api.protocol === 'http:' ? 'http' : 'https' }),
      })
      this.client = { key: account.key, stripe }
    }
    return this.client.stripe
  }

  async open({ course, courseName, language, currency, amount, presale, buyer, webOrigin }: NewCheckout): Promise<{ url: string }> {
    const origin = webOrigin.replace(/\/+$/, '')
    // On the payment itself: every later notice about it leads back here.
    const metadata = { course, language, presale: String(presale), ...(buyer && { userId: buyer.userId }) }
    const session = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      locale: LOCALES[language],
      allowed_payment_method_types: ['card'],
      line_items: [{ quantity: 1, price_data: { currency: currency.toLowerCase(), unit_amount: amount, product_data: { name: courseName } } }],
      ...(buyer && { customer_email: buyer.email }),
      // The country of the bill is checked after the payment too.
      billing_address_collection: 'required',
      payment_intent_data: { metadata, description: courseName },
      metadata,
      success_url: `${origin}/compra/{CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/comprar/${encodeURIComponent(course)}`,
      expires_at: Math.floor(Date.now() / 1000) + PAGE_MINUTES * 60,
    })
    if (!session.url) throw new Error('Stripe opened a page without an address.')
    return { url: session.url }
  }

  async paymentOf(checkoutId: string): Promise<string | null> {
    try {
      return idOf((await this.stripe.checkout.sessions.retrieve(checkoutId)).payment_intent)
    } catch (error) {
      if (isMissing(error)) return null
      throw error
    }
  }

  async find(paymentId: string): Promise<CoursePayment | null> {
    const payment = await this.stripe.paymentIntents.retrieve(paymentId, { expand: ['latest_charge.refunds'] }).catch((error: unknown) => {
      if (isMissing(error)) return null
      throw error
    })
    const course = payment?.metadata.course
    // The same account may sell other things.
    if (!payment || !course) return null

    const charge = typeof payment.latest_charge === 'object' ? payment.latest_charge : null
    // `charge.disputed` stays true for good: only the disputes themselves tell how they ended.
    const disputes = charge?.disputed ? (await this.stripe.disputes.list({ charge: charge.id, limit: 100 })).data : []
    const disputeWon = disputes.length > 0 && disputes.every(({ status }) => FOR_THE_HOUSE.has(status))
    const countries = [charge?.billing_details.address?.country, charge?.payment_method_details?.card?.country]
    return {
      id: payment.id,
      course,
      paid: payment.status === 'succeeded',
      paidAt: new Date((charge?.created ?? payment.created) * 1000),
      userId: payment.metadata.userId ?? null,
      email: charge?.billing_details.email?.trim().toLowerCase() || null,
      language: parseLanguage(payment.metadata.language ?? '') ?? DEFAULT_LANGUAGE,
      amount: payment.amount_received,
      currency: payment.currency.toUpperCase(),
      presale: payment.metadata.presale === 'true',
      countries: countries.filter((country): country is string => typeof country === 'string' && country !== ''),
      disputed: (charge?.disputed ?? false) && !disputeWon,
      disputeWon,
      moneyReturn: moneyReturnOf(payment.amount_received, charge?.refunds?.data ?? []),
    }
  }

  async returnMoney(paymentId: string, attempt: number): Promise<void> {
    try {
      await this.stripe.refunds.create({ payment_intent: paymentId }, { idempotencyKey: `return-${paymentId}-${attempt}` })
    } catch (error) {
      if (!(error instanceof Stripe.errors.StripeError)) throw error
      if (error.code === 'charge_already_refunded') return
      // Stripe out of reach says nothing about the return: the next turn asks again.
      if (error instanceof Stripe.errors.StripeConnectionError || error instanceof Stripe.errors.StripeAPIError) throw error
      throw new CheckoutRefusedError(error.code ?? error.type)
    }
  }

  // Stripe signs the exact bytes of the body, with the time in it: an old notice sent again by someone
  // else is refused too.
  readNotice({ body, headers }: RawNotice): StripeNotice {
    const secret = getStripeWebhookSecret()
    if (!secret || !getStripeAccount()) return { kind: 'off' }
    let event: Stripe.Event
    try {
      event = Stripe.webhooks.constructEvent(Buffer.from(body), headers['stripe-signature'] ?? '', secret)
    } catch {
      return { kind: 'forged' }
    }
    if (!NOTICES.has(event.type)) return { kind: 'ignored' }
    const paymentId = idOf((event.data.object as { payment_intent?: unknown }).payment_intent)
    return paymentId ? { kind: 'payment', paymentId } : { kind: 'ignored' }
  }
}
