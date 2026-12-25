'use server'

import { revalidatePath } from 'next/cache'
import type { NoticePlatform, SaleKey } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { reportError } from '@/lib/report-error'
import { getI18n } from '@/i18n/server'
import { plural } from '@/i18n/format'

type Result = { ok: boolean; text: string }
type Product = { platform: NoticePlatform; productId: string }

// Server actions are public endpoints: the role is checked here too, not only by the page.
// `change` answers with what to tell the admin.
async function asAdmin(failed: string, change: (token: string) => Promise<string>): Promise<Result> {
  const session = await getSession()
  if (session?.role !== 'ADMIN') return { ok: false, text: failed }
  try {
    const text = await change(session.apiToken)
    revalidatePath('/admin/vendas')
    return { ok: true, text }
  } catch (error) {
    reportError('admin: changeSale', error)
    return { ok: false, text: failed }
  }
}

export async function sendSaleCode({ platform, orderId, productId }: SaleKey, email: string): Promise<Result> {
  const text = (await getI18n()).t.sales
  return asAdmin(text.sendFailed, async (token) => {
    await apiClient.admin.sendSaleCode({ platform, orderId, productId, email }, token)
    return text.sent
  })
}

export async function linkProduct({ platform, productId, course }: Product & { course: string }): Promise<Result> {
  const { t, locale } = await getI18n()
  return asAdmin(t.sales.failed, async (token) => {
    const { delivered } = await apiClient.admin.linkProduct({ platform, productId, course }, token)
    return delivered > 0 ? plural(locale, delivered, t.sales.linkedWaiting) : t.sales.linked
  })
}

export async function unlinkProduct({ platform, productId }: Product): Promise<Result> {
  const text = (await getI18n()).t.sales
  return asAdmin(text.failed, async (token) => {
    await apiClient.admin.unlinkProduct({ platform, productId }, token)
    return text.unlinkedDone
  })
}
