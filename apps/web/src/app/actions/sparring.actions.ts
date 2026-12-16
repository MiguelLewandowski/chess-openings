'use server'

import { revalidatePath } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import type { SparringReward } from '@chess-openings/domain'
import { getSession } from '@/lib/session'
import { apiClient } from '@/lib/api-client'
import { apiErrorStatus, type SparringReport } from '@/lib/sparring'

// The answer of a sparring call, telling a refusal of the API ("not-found": the game was never
// recorded) from no answer at all ("error"), so the page never claims a review was saved when
// it was not.
export type SparringActionResult =
  | { status: 'ok'; reward: SparringReward }
  | { status: 'not-found' }
  | { status: 'error' }
  | { status: 'signed-out' }

async function call(run: (token: string) => Promise<SparringReward>): Promise<SparringActionResult> {
  const session = await getSession()
  if (!session) return { status: 'signed-out' }
  try {
    const reward = await run(session.apiToken)
    revalidatePath('/painel')
    return { status: 'ok', reward }
  } catch (error) {
    // An expired session redirects to sign in again; that must not be swallowed.
    unstable_rethrow(error)
    return apiErrorStatus(error) === 404 ? { status: 'not-found' } : { status: 'error' }
  }
}

// A game against the engine is over. The API replays it and decides the XP.
export async function recordSparringGameAction(game: SparringReport): Promise<SparringActionResult> {
  return call((token) => apiClient.sparring.record(game, token))
}

export async function reviewSparringGameAction(gameId: string): Promise<SparringActionResult> {
  return call((token) => apiClient.sparring.review(gameId, token))
}
