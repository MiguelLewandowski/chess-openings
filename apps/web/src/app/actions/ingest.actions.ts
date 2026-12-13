'use server'

import { getSession } from '@/lib/session'
import { apiClient, type IngestStudyInput } from '@/lib/api-client'
import { revalidatePath } from 'next/cache'
import { getI18n } from '@/i18n/server'
import { format } from '@/i18n/format'

export async function importStudyAction(input: IngestStudyInput) {
  const [session, { t: messages }] = await Promise.all([getSession(), getI18n()])
  const t = messages.admin.actions
  if (!session) return { success: false, error: t.notAuthenticated }
  // Server actions are public endpoints: check the role here too, not only in the UI.
  if (session.role !== 'ADMIN') return { success: false, error: t.onlyAdminsImport }

  try {
    const opening = await apiClient.ingestor.study(input, session.apiToken)
    revalidatePath('/openings')
    return { success: true, message: format(t.imported, { name: opening.name }) }
  } catch (error) {
    return { success: false, error: apiErrorMessage(error, t.unknownImportError) }
  }
}

// api-client errors read "API error 400: {json}"; show the API's own message, which for an
// unreviewed study says how many passages still carry [REVISAR].
function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback
  const body = error.message.replace(/^API error \d+: /, '')
  try {
    const parsed = JSON.parse(body) as { message?: unknown }
    if (typeof parsed.message === 'string') return parsed.message
  } catch {
    // not JSON: fall through to the raw message
  }
  return error.message
}
