import type { NoticePlatform, SalesPlatform, SaleStatus, SaleTally } from '@chess-openings/domain'

export interface AdminSale {
  platform: SalesPlatform
  orderId: string
  productId: string
  status: SaleStatus
  course: string | null
  email: string | null
  emailedAt: string | null
  code: string | null
  redeemed: boolean
  createdAt: string
}

export interface SalesPage {
  // Approved purchases of a product not linked to a course.
  waiting: number
  month: SaleTally & { month: string }
  platforms: { platform: NoticePlatform; ready: boolean; noticeUrl: string | null }[]
  products: { platform: NoticePlatform; productId: string; course: string }[]
  sales: AdminSale[]
}

export type SaleState = 'reversed' | 'unlinked' | 'unlinkedNoEmail' | 'opened' | 'sent' | 'notSent' | 'noEmail'

// The one thing the admin needs to know about a sale.
export function saleState(sale: AdminSale): SaleState {
  if (sale.status === 'REVERSED') return 'reversed'
  if (!sale.code) return sale.email ? 'unlinked' : 'unlinkedNoEmail'
  if (sale.redeemed) return 'opened'
  if (sale.emailedAt) return 'sent'
  return sale.email ? 'notSent' : 'noEmail'
}
