'use server'

import { revalidatePath } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import type { FoundGameMistake, GameMistakeAttemptOutcome, GameMistakeNext, GamePlatform, MistakeGames, PuzzleRun, SavedGameMistakes } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { apiErrorStatus } from '@/lib/sparring'
import { retryAfterSeconds } from '@/lib/mistake-timing'

// A platform call can fail in ways the page explains differently: no such player, the platform
// (or our limit) asking to wait, or no answer at all.
export type MistakeCallResult<T> =
  | { status: 'ok'; value: T }
  | { status: 'not-found' }
  | { status: 'busy'; retryAfter: number | null }
  | { status: 'error' }
  | { status: 'signed-out' }

async function call<T>(run: (token: string) => Promise<T>): Promise<MistakeCallResult<T>> {
  const session = await getSession()
  if (!session) return { status: 'signed-out' }
  try {
    return { status: 'ok', value: await run(session.apiToken) }
  } catch (error) {
    unstable_rethrow(error)
    const status = apiErrorStatus(error)
    if (status === 404) return { status: 'not-found' }
    if (status === 429 || status === 503) return { status: 'busy', retryAfter: retryAfterSeconds(error) }
    return { status: 'error' }
  }
}

// The recent games to analyse in the browser. Nothing is stored by this call.
export async function loadMistakeGamesAction(platform: GamePlatform, username: string): Promise<MistakeCallResult<MistakeGames>> {
  return call((token) => apiClient.mistakes.games(platform, username, token))
}

// The mistakes found become the student's cards; the API checks each against the real game.
export async function saveMistakesAction(platform: GamePlatform, username: string, found: FoundGameMistake[]): Promise<MistakeCallResult<SavedGameMistakes>> {
  const result = await call((token) => apiClient.mistakes.save(platform, username, found, token))
  if (result.status === 'ok') revalidatePath('/treino/erros')
  return result
}

// The next due card, asked from the board without reloading the page.
export async function nextMistakeAction(): Promise<GameMistakeNext | null> {
  const session = await getSession()
  if (!session) return null
  return apiClient.mistakes.next(session.apiToken)
}

// attemptId names the answer: sending it again returns the first result instead of paying twice.
export async function answerMistakeAction(mistakeId: string, run: PuzzleRun, attemptId: string): Promise<GameMistakeAttemptOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.mistakes.attempt(mistakeId, run, attemptId, session.apiToken)
  revalidatePath('/treino/erros')
  revalidatePath('/painel')
  return outcome
}
