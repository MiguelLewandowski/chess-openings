'use server'

import { revalidatePath } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import type { SparringReward } from '@chess-openings/domain'
import { getSession } from '@/lib/session'
import { apiClient, type SparringGameReport } from '@/lib/api-client'

// A game against the engine is over. The API replays it and decides the XP; null without a
// session or when the API could not be reached (the game itself is not lost: it was played).
export async function recordSparringGameAction(game: SparringGameReport): Promise<SparringReward | null> {
  const session = await getSession()
  if (!session) return null
  try {
    const reward = await apiClient.sparring.record(game, session.apiToken)
    revalidatePath('/painel')
    return reward
  } catch (error) {
    // An expired session redirects to sign in again; that must not be swallowed.
    unstable_rethrow(error)
    return null
  }
}

export async function reviewSparringGameAction(gameId: string): Promise<SparringReward | null> {
  const session = await getSession()
  if (!session) return null
  try {
    const reward = await apiClient.sparring.review(gameId, session.apiToken)
    revalidatePath('/painel')
    return reward
  } catch (error) {
    // An expired session redirects to sign in again; that must not be swallowed.
    unstable_rethrow(error)
    return null
  }
}
