'use server'

import { revalidatePath } from 'next/cache'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { reminderLinkFailure, type ReminderLinkOutcome } from '@/lib/study-reminders'

// From the link in the e-mail: no session, the signed token is the proof. Off only; turning the
// reminders back on is done from the profile, logged in.
export async function unsubscribeByLinkAction(token: string): Promise<ReminderLinkOutcome> {
  if (!token) return 'invalid'
  try {
    await apiClient.reminders.unsubscribe(token)
    return 'off'
  } catch (error) {
    const failure = reminderLinkFailure(error)
    if (failure === 'failed') console.error('Study reminder link error:', error)
    return failure
  }
}

// From the question at the end of a lesson. No revalidatePath: it would draw the lesson again, and
// the answer the student is reading would go. The profile reads the choice when it opens.
export async function answerReminderQuestionAction(enabled: boolean): Promise<boolean> {
  const session = await getSession()
  if (!session) return false
  await apiClient.reminders.setPreference(enabled, session.apiToken)
  return true
}

// From the profile, signed in.
export async function setStudyRemindersAction(enabled: boolean): Promise<{ enabled: boolean } | null> {
  const session = await getSession()
  if (!session) return null
  const result = await apiClient.reminders.setPreference(enabled, session.apiToken)
  revalidatePath('/profile')
  return result
}
