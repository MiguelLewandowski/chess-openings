'use server'

import { revalidatePath } from 'next/cache'
import type { PuzzleAttemptOutcome, PuzzleNext, PuzzleRun, PuzzleRushOutcome, PuzzleSource } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'

// The next puzzle of a training run, asked from the board without reloading the page.
export async function nextPuzzleAction(source: PuzzleSource, theme?: string): Promise<PuzzleNext | null> {
  const session = await getSession()
  if (!session) return null
  return apiClient.puzzles.next(source, theme, session.apiToken)
}

// attemptId names the answer: sending it again returns the first result instead of paying twice.
export async function answerPuzzleAction(puzzleId: string, run: PuzzleRun, attemptId: string, source: PuzzleSource): Promise<PuzzleAttemptOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.puzzles.attempt(puzzleId, run, attemptId, source, session.apiToken)
  // The daily goal in the menu and the training page's rating.
  revalidatePath('/treino')
  revalidatePath('/painel')
  return outcome
}

export async function finishRushAction(score: number, attemptId: string): Promise<PuzzleRushOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.puzzles.finishRush(score, attemptId, session.apiToken)
  revalidatePath('/treino')
  revalidatePath('/painel')
  return outcome
}
