'use server'

import { revalidatePath } from 'next/cache'
import type { SafetyAttemptOutcome, SafetyNext } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'

// The next position of the safety drill, asked from the board without reloading the page.
export async function nextSafetyAction(): Promise<SafetyNext | null> {
  const session = await getSession()
  if (!session) return null
  return apiClient.safety.next(session.apiToken)
}

// attemptId names the answer: sending it again returns the first result instead of paying twice.
export async function answerSafetyAction(cardId: string, squares: string[], attemptId: string): Promise<SafetyAttemptOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.safety.attempt(cardId, squares, attemptId, session.apiToken)
  revalidatePath('/treino')
  revalidatePath('/painel')
  return outcome
}
