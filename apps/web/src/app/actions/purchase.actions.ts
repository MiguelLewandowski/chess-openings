'use server'

import { apiClient } from '@/lib/api-client'
import { purchaseProblem, type PurchaseProblem } from '@/lib/purchase'
import { reportError } from '@/lib/report-error'
import { getSession } from '@/lib/session'
import { getLocale } from '@/i18n/server'

// The browser says which course and which country; the price is the API's.
export async function openPaymentPage(course: string, country: string): Promise<{ url: string } | { problem: PurchaseProblem }> {
  const [session, language] = await Promise.all([getSession(), getLocale()])
  try {
    return await apiClient.checkout.open({ course, country, language }, session?.apiToken)
  } catch (error) {
    const problem = purchaseProblem(error)
    if (problem === 'UNKNOWN') reportError('checkout: open', error)
    return { problem }
  }
}
