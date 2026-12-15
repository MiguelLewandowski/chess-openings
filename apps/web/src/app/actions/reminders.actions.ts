'use server'

import { revalidatePath } from 'next/cache'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { reminderLinkFailure, type ReminderLinkOutcome } from '@/lib/study-reminders'

// From the link in the e-mail: no session, the signed token is the proof.
export async function changeRemindersByLinkAction(token: string, enabled: boolean): Promise<ReminderLinkOutcome> {
  if (!token) return 'invalid'
  try {
    await (enabled ? apiClient.reminders.resubscribe(token) : apiClient.reminders.unsubscribe(token))
    return enabled ? 'on' : 'off'
  } catch (error) {
    const failure = reminderLinkFailure(error)
    if (failure === 'failed') console.error('Study reminder link error:', error)
    return failure
  }
}

// From the profile, signed in.
export async function setStudyRemindersAction(enabled: boolean): Promise<{ enabled: boolean } | null> {
  const session = await getSession()
  if (!session) return null
  const result = await apiClient.reminders.setPreference(enabled, session.apiToken)
  revalidatePath('/profile')
  return result
}
