import { describe, expect, it } from 'vitest'
import { saleState, type AdminSale } from '../sale-state'

const SALE: AdminSale = {
  platform: 'HOTMART', orderId: 'HP1', productId: '77', status: 'APPROVED', course: 'siciliana', email: 'comprador@example.com',
  emailedAt: '2026-12-24T12:00:00.000Z', code: 'ABCD-EFGH-JKMN', redeemed: false, createdAt: '2026-12-24T12:00:00.000Z',
}

describe('saleState', () => {
  it.each([
    ['sent', {}],
    ['opened', { redeemed: true }],
    ['notSent', { emailedAt: null }],
    ['noEmail', { emailedAt: null, email: null }],
    ['unlinked', { code: null, course: null, emailedAt: null }],
    ['unlinkedNoEmail', { code: null, course: null, email: null, emailedAt: null }],
    ['reversed', { status: 'REVERSED', redeemed: true, email: null }],
    ['reversedHere', { platform: 'STRIPE', status: 'REVERSED', email: null }],
  ] as const)('%s', (state, change) => {
    expect(saleState({ ...SALE, ...change })).toBe(state)
  })
})
