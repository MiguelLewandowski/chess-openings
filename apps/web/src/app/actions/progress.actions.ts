'use server'

import { getSession } from '@/lib/session'
import { revalidatePath } from 'next/cache'
import { apiClient } from '@/lib/api-client'
import type { ExerciseCompletion, PracticeAttempt } from '@chess-openings/domain'

// attemptId names the run: sending it again returns the first answer instead of counting twice.
export async function completeExerciseAction(
  exerciseId: string,
  attempt: PracticeAttempt,
  attemptId?: string,
): Promise<ExerciseCompletion | null> {
  const session = await getSession()
  if (!session) return null

  const completion = await apiClient.progress.complete(exerciseId, attempt, session.apiToken, attemptId)
  revalidatePath('/openings')
  return completion
}
