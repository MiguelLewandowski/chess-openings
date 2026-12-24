'use server'

import { revalidatePath } from 'next/cache'
import type { PuzzleAttemptOutcome, PuzzleNext, PuzzleRun, PuzzleRushOutcome, PuzzleRushStart, PuzzleSource } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'

// The next puzzle of a training run, asked from the board without reloading the page.
export async function nextPuzzleAction(source: PuzzleSource, theme?: string, after?: string): Promise<PuzzleNext | null> {
  const session = await getSession()
  if (!session) return null
  return apiClient.puzzles.next(source, theme, session.apiToken, after)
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

// The clock starts once the run is open: the API stores when, and which puzzles it served.
export async function startRushAction(): Promise<PuzzleRushStart | null> {
  const session = await getSession()
  if (!session) return null
  return apiClient.puzzles.startRush(session.apiToken)
}

export async function finishRushAction(runId: string, score: number): Promise<PuzzleRushOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.puzzles.finishRush(runId, score, session.apiToken)
  revalidatePath('/treino')
  revalidatePath('/painel')
  return outcome
}
