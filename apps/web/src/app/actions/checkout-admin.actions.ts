'use server'

import { revalidatePath } from 'next/cache'
import { priceProblem, type CoursePriceInput, type PresaleTally } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { apiErrorCode } from '@/lib/api-error'
import { getSession } from '@/lib/session'
import { reportError } from '@/lib/report-error'
import { getI18n } from '@/i18n/server'
import { plural } from '@/i18n/format'

// `code`: the refusal, in the API's name.
type Result = { ok: boolean; text: string; code?: string }

// Server actions are public endpoints: the role is checked here too, not only by the page.
// `refusals`: what to say for each refusal the API names; any other failure says `failed`.
async function asAdmin(failed: string, refusals: Record<string, string>, change: (token: string) => Promise<string>): Promise<Result> {
  const session = await getSession()
  if (session?.role !== 'ADMIN') return { ok: false, text: failed }
  try {
    const text = await change(session.apiToken)
    revalidatePath('/', 'layout')
    return { ok: true, text }
  } catch (error) {
    const code = apiErrorCode(error) ?? ''
    const refusal = refusals[code]
    if (refusal) return { ok: false, text: refusal, code }
    reportError('admin: changeCheckout', error)
    return { ok: false, text: failed }
  }
}

// `delivered`: the administrator read that clearing the day delivers the presale, and saved again.
export async function savePrice(course: string, input: CoursePriceInput, delivered: boolean): Promise<Result> {
  const text = (await getI18n()).t.checkoutAdmin.price
  const problem = priceProblem(input, new Date())
  if (problem) return { ok: false, text: text.problems[problem] }
  return asAdmin(text.failed, { PRESALE_DELIVERY: text.delivers, PRESALE_BEING_RETURNED: text.beingReturned }, async (token) => {
    await apiClient.admin.savePrice(course, { ...input, delivered }, token)
    return text.saved
  })
}

export async function stopSelling(course: string): Promise<Result> {
  const text = (await getI18n()).t.checkoutAdmin.price
  return asAdmin(text.failed, { PRESALE_OWED: text.owed, PRESALE_BEING_RETURNED: text.beingReturned }, async (token) => {
    await apiClient.admin.removePrice(course, token)
    return text.stopped
  })
}

// `agreed`: the numbers the administrator read before confirming. If they changed, nothing happens.
export async function callOffPresale(course: string, agreed: PresaleTally): Promise<Result> {
  const text = (await getI18n()).t.checkoutAdmin.presales
  return asAdmin(text.failed, { PRESALE_CHANGED: text.changed, NO_PRESALE: text.changed, CHECKOUT_OFF: text.off }, async (token) => {
    await apiClient.admin.callOffPresale(course, agreed, token)
    return text.started
  })
}

// `unsure`: also the ones that may have got the e-mail already.
export async function tellBuyers(course: string, unsure: boolean): Promise<Result> {
  const text = (await getI18n()).t.checkoutAdmin.arrival
  return asAdmin(text.notSent, { COURSE_NOT_READY: text.notReady }, async (token) => {
    await apiClient.admin.tellBuyers(course, unsure, token)
    return text.started
  })
}

export async function retryReturns(): Promise<Result> {
  const { t, locale } = await getI18n()
  return asAdmin(t.checkoutAdmin.back.failed, {}, async (token) => {
    const { retried } = await apiClient.admin.retryReturns(token)
    return plural(locale, retried, t.checkoutAdmin.back.retried)
  })
}
