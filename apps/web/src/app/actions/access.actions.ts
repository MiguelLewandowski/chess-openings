'use server'

import { revalidatePath } from 'next/cache'
import { ACCESS_MODES, isGuestEmail, type AccessMode } from '@chess-openings/domain'
import { apiClient, type AccessCodeRow } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'

const accessText = async () => (await getI18n()).t.access

export type RedeemOutcome =
  | { ok: true; course: string; courseName: string }
  | { ok: false; error: string; needsAccount?: boolean }

// The student types (or the link brings) a code. A guest is sent to create an account: the API
// refuses guests, since the access would be lost with the guest cookie.
export async function redeemAccessCode(code: string): Promise<RedeemOutcome> {
  const { errors } = await accessText()
  if (!code.trim()) return { ok: false, error: errors.EMPTY }
  const session = await getSession()
  if (!session || isGuestEmail(session.email)) return { ok: false, error: errors.GUEST_CANNOT_REDEEM, needsAccount: true }

  const result = await apiClient.access.redeem(code, session.apiToken)
  if (!result.ok) return { ok: false, error: errors[result.code] }
  revalidatePath('/openings', 'layout')
  return { ok: true, course: result.course, courseName: result.courseName }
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
    console.error('Failed to generate access codes:', error)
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
    console.error('Failed to set course access mode:', error)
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
    console.error('Failed to change course access:', error)
    return { ok: false, error: admin.failed }
  }
}
