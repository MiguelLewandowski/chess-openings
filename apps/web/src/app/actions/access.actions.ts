'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ACCESS_MODES, isGuestEmail, type AccessMode } from '@chess-openings/domain'
import { apiClient, type AccessCodeRow } from '@/lib/api-client'
import { accountHref, type RedeemErrorCode } from '@/lib/course-access'
import { ownedCourse, type OwnedCourseView } from '@/lib/owned-course'
import { getSession, logout } from '@/lib/session'
import { reportError } from '@/lib/report-error'
import { getI18n } from '@/i18n/server'

const accessText = async () => (await getI18n()).t.access

export type RedeemOutcome =
  // `already`: the course was in the account before, so no use of the code was spent.
  | { ok: true; already: boolean; course: OwnedCourseView }
  | { ok: false; code: RedeemErrorCode }

// The code of the link or the one typed. The page asks a guest for an account before this: the API
// refuses guests, since the access would be lost with the guest cookie.
export async function redeemAccessCode(code: string): Promise<RedeemOutcome> {
  const session = await getSession()
  if (!session || isGuestEmail(session.email)) return { ok: false, code: 'GUEST_CANNOT_REDEEM' }

  const result = await apiClient.access.redeem(code, session.apiToken)
  if (!result.ok) return result
  revalidatePath('/openings', 'layout')

  // The code is spent by now: not finding the book must not read as a failure.
  const { t, locale } = await getI18n()
  const opening = await apiClient.openings.findBySlug(result.course, session.apiToken).catch(() => null)
  const course = opening ? ownedCourse(opening, locale, t) : { book: null, author: null, action: { label: t.access.redeem.open, href: `/openings/${result.course}`, lesson: null } }
  return { ok: true, already: result.already, course }
}

// Whoever spent the code in another account of theirs: out of this one, and back to the code.
export async function switchAccount(code: string): Promise<void> {
  await logout()
  redirect(accountHref('login', code))
}

// Server actions are public endpoints: the role is checked here too, not only by the page.
async function adminToken(): Promise<string | null> {
  const session = await getSession()
  return session?.role === 'ADMIN' ? session.apiToken : null
}

type AdminResult = { ok: true; message: string } | { ok: false; error: string }

export async function generateAccessCodes(input: {
  course: string
  count: number
  maxUses: number
  validDays: number | null
  note: string
}): Promise<{ ok: true; codes: string[] } | { ok: false; error: string }> {
  const { admin } = await accessText()
  const token = await adminToken()
  if (!token) return { ok: false, error: admin.failed }
  const expiresAt = input.validDays ? new Date(Date.now() + input.validDays * 24 * 60 * 60 * 1000).toISOString() : undefined
  try {
    const codes = await apiClient.admin.generateCodes(
      { course: input.course, count: input.count, maxUses: input.maxUses, expiresAt, note: input.note.trim() || undefined },
      token,
    )
    revalidatePath('/admin/codigos')
    return { ok: true, codes: codes.map((c) => c.code) }
  } catch (error) {
    reportError('admin: generateAccessCodes', error)
    return { ok: false, error: admin.failed }
  }
}

export async function listAccessCodes(course: string): Promise<AccessCodeRow[]> {
  const token = await adminToken()
  if (!token) return []
  return apiClient.admin.listCodes(course, token)
}

export async function setCourseAccessMode(course: string, mode: AccessMode, freeLessonCount: number): Promise<AdminResult> {
  const { admin } = await accessText()
  const token = await adminToken()
  if (!token || !ACCESS_MODES.includes(mode)) return { ok: false, error: admin.failed }
  try {
    await apiClient.admin.setMode(course, mode, freeLessonCount, token)
    revalidatePath('/', 'layout')
    return { ok: true, message: admin.saved }
  } catch (error) {
    reportError('admin: setCourseAccessMode', error)
    return { ok: false, error: admin.failed }
  }
}

export async function changeCourseAccess(action: 'grant' | 'revoke', email: string, course: string): Promise<AdminResult> {
  const { admin } = await accessText()
  const token = await adminToken()
  if (!token) return { ok: false, error: admin.failed }
  try {
    if (action === 'grant') await apiClient.admin.grant(email, course, token)
    else await apiClient.admin.revoke(email, course, token)
    return { ok: true, message: action === 'grant' ? admin.granted : admin.revoked }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 404')) return { ok: false, error: admin.userNotFound }
    reportError('admin: changeCourseAccess', error)
    return { ok: false, error: admin.failed }
  }
}
