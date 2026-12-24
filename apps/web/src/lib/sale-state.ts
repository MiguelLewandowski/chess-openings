import type { SalesPlatform, SaleStatus } from '@chess-openings/domain'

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
  platforms: { platform: SalesPlatform; ready: boolean }[]
  products: { platform: SalesPlatform; productId: string; course: string }[]
  sales: AdminSale[]
}

export const PLATFORM_NAMES: Record<SalesPlatform, string> = { HOTMART: 'Hotmart', KIWIFY: 'Kiwify' }

// Where the platform sends its notices.
export const noticeAddress = (apiBase: string, platform: SalesPlatform): string =>
  `${apiBase.replace(/\/+$/, '')}/sale-notices/${platform.toLowerCase()}`

export type SaleState = 'reversed' | 'unlinked' | 'opened' | 'sent' | 'notSent' | 'noEmail'

// The one thing the admin needs to know about a sale.
export function saleState(sale: AdminSale): SaleState {
  if (sale.status === 'REVERSED') return 'reversed'
  if (!sale.code) return 'unlinked'
  if (sale.redeemed) return 'opened'
  if (sale.emailedAt) return 'sent'
  return sale.email ? 'notSent' : 'noEmail'
}
