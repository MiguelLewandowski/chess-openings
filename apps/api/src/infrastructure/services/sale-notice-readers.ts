import { createHash, createHmac, timingSafeEqual } from 'crypto'
import { Injectable } from '@nestjs/common'
import type { ISaleNoticeReader, RawNotice, ReadNotice, SaleStatus } from '@chess-openings/domain'
import { getHotmartWebhookToken, getKiwifyWebhookToken } from '../../common/env'

// Compares digests, so neither the time taken nor the length says anything about the secret.
function sameSecret(received: unknown, expected: string): boolean {
  if (typeof received !== 'string') return false
  const digest = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(digest(received), digest(expected))
}

function parse(body: Uint8Array): unknown {
  try {
    return JSON.parse(Buffer.from(body).toString('utf8'))
  } catch {
    return null
  }
}

// The value at a path of the body, whatever shape the body has.
function at(body: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>((value, key) => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined), body)
}

// An order or product number: short text, or a number.
function idAt(body: unknown, ...path: string[]): string | null {
  const value = at(body, ...path)
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : ''
  return text && text.length <= 100 ? text : null
}

// Loose on purpose: whether the address works is the mail server's to say.
function emailAt(body: unknown, ...path: string[]): string | null {
  const value = at(body, ...path)
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return email.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ? email : null
}

// https://developers.hotmart.com/docs/pt-BR/2.0.0/webhook/purchase-webhook/
// Hotmart sends the account's token in a header. PURCHASE_COMPLETE (the refund period ended) also
// proves the payment: it delivers a sale whose approval was lost.
const HOTMART_EVENTS = new Map<unknown, SaleStatus>([
  ['PURCHASE_APPROVED', 'APPROVED'],
  ['PURCHASE_COMPLETE', 'APPROVED'],
  ['PURCHASE_REFUNDED', 'REVERSED'],
  ['PURCHASE_CHARGEBACK', 'REVERSED'],
])

@Injectable()
export class HotmartNoticeReader implements ISaleNoticeReader {
  readonly platform = 'HOTMART'

  read({ body, headers }: RawNotice): ReadNotice {
    const token = getHotmartWebhookToken()
    if (!token) return { kind: 'off' }
    if (!sameSecret(headers['x-hotmart-hottok'], token)) return { kind: 'forged' }

    const json = parse(body)
    const event = at(json, 'event')
    if (typeof event !== 'string') return { kind: 'unreadable', field: 'event' }
    const status = HOTMART_EVENTS.get(event)
    if (!status) return { kind: 'ignored' }
    if (at(json, 'version') !== '2.0.0') return { kind: 'unreadable', field: 'version' }

    // Part of the money came back: the buyer still has the course.
    const purchase = at(json, 'data', 'purchase', 'status')
    if (purchase === 'PARTIALLY_REFUNDED') return { kind: 'ignored' }
    if (status === 'APPROVED' && purchase !== 'APPROVED' && purchase !== 'COMPLETE') return { kind: 'unreadable', field: 'data.purchase.status' }

    const orderId = idAt(json, 'data', 'purchase', 'transaction')
    if (!orderId) return { kind: 'unreadable', field: 'data.purchase.transaction' }
    const productId = idAt(json, 'data', 'product', 'id')
    if (!productId) return { kind: 'unreadable', field: 'data.product.id' }
    return { kind: 'sale', notice: { platform: this.platform, orderId, productId, status, email: emailAt(json, 'data', 'buyer', 'email') } }
  }
}

// https://docs.kiwify.com.br/api-reference/webhooks/receiving
// Kiwify signs the exact bytes of the body with the webhook's token (HMAC-SHA1, in the address).
const KIWIFY_EVENTS = new Map<unknown, { status: SaleStatus; orderStatus: string }>([
  ['order_approved', { status: 'APPROVED', orderStatus: 'paid' }],
  ['order_refunded', { status: 'REVERSED', orderStatus: 'refunded' }],
  ['chargeback', { status: 'REVERSED', orderStatus: 'chargedback' }],
])

@Injectable()
export class KiwifyNoticeReader implements ISaleNoticeReader {
  readonly platform = 'KIWIFY'

  read({ body, query }: RawNotice): ReadNotice {
    const token = getKiwifyWebhookToken()
    if (!token) return { kind: 'off' }
    if (!sameSecret(query.signature, createHmac('sha1', token).update(body).digest('hex'))) return { kind: 'forged' }

    const json = parse(body)
    // An abandoned cart comes without a type.
    const event = KIWIFY_EVENTS.get(at(json, 'webhook_event_type'))
    if (!event) return { kind: 'ignored' }
    if (at(json, 'order_status') !== event.orderStatus) return { kind: 'unreadable', field: 'order_status' }

    const orderId = idAt(json, 'order_id')
    if (!orderId) return { kind: 'unreadable', field: 'order_id' }
    // The documentation names the Product and Customer blocks but not what is inside them. These two
    // names are an assumption: without the product the notice is refused, never guessed.
    const productId = idAt(json, 'Product', 'product_id')
    if (!productId) return { kind: 'unreadable', field: 'Product.product_id' }
    return { kind: 'sale', notice: { platform: this.platform, orderId, productId, status: event.status, email: emailAt(json, 'Customer', 'email') } }
  }
}
