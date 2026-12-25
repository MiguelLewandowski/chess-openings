'use server'

import { revalidatePath } from 'next/cache'
import type { FoundGameMistake, GameMistakeAttemptOutcome, GameMistakeNext, GamePlatform, MistakeGames, PuzzleRun, SavedGameMistakes } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { callPlatform, type PlatformCall } from '@/lib/platform-call'
import { getSession } from '@/lib/session'

export type MistakeCallResult<T> = PlatformCall<T> | { status: 'signed-out' }

async function call<T>(run: (token: string) => Promise<T>): Promise<MistakeCallResult<T>> {
  const session = await getSession()
  return session ? callPlatform(() => run(session.apiToken)) : { status: 'signed-out' }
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
