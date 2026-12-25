'use server'

import { apiClient } from '@/lib/api-client'
import { getSession, logout } from '@/lib/session'
import { reportError } from '@/lib/report-error'
import { getI18n } from '@/i18n/server'

// Null when the account is gone. The page then clears this browser and leaves (see DeleteAccount).
export async function deleteAccountAction(formData: FormData): Promise<{ error: string } | null> {
  const { t } = await getI18n()
  const messages = t.settings.data
  const session = await getSession()
  if (!session) return { error: messages.failed }

  try {
    await apiClient.account.delete(String(formData.get('password') ?? ''), session.apiToken)
  } catch (error) {
    if (!(error instanceof Error && error.message.startsWith('API error'))) throw error
    if (error.message.startsWith('API error 403')) return { error: messages.wrongPassword }
    if (error.message.startsWith('API error 429')) return { error: messages.tooMany }
    reportError('deleteAccount', error)
    return { error: messages.failed }
  }
  await logout()
  return null
}
