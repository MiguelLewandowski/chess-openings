'use server'

import { getSession } from '@/lib/session'
import { revalidatePath } from 'next/cache'
import { apiClient } from '@/lib/api-client'
import { isDailyGoalOption, type ExerciseCompletion, type PomodoroOutcome, type PracticeAttempt, type PracticeDetail } from '@chess-openings/domain'

// attemptId names the run: sending it again returns the first answer instead of counting twice.
export async function completeExerciseAction(
  exerciseId: string,
  attempt: PracticeAttempt & PracticeDetail,
  attemptId?: string,
): Promise<ExerciseCompletion | null> {
  const session = await getSession()
  if (!session) return null

  const completion = await apiClient.progress.complete(exerciseId, attempt, session.apiToken, attemptId)
  revalidatePath('/openings')
  return completion
}

// The goal picker on the dashboard: a plain form, so it works before the page is interactive.
export async function setDailyGoalAction(formData: FormData): Promise<void> {
  const session = await getSession()
  if (!session) return
  const goal = Number(formData.get('goal'))
  if (!isDailyGoalOption(goal)) return

  await apiClient.progress.setDailyGoal(goal, session.apiToken)
  revalidatePath('/painel')
}

// A focus block the timer says is over. The API decides whether it counts.
export async function finishPomodoroAction(startedAt: number, endedAt: number): Promise<PomodoroOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.progress.finishPomodoro(new Date(startedAt).toISOString(), new Date(endedAt).toISOString(), session.apiToken)
  revalidatePath('/painel')
  return outcome
}
