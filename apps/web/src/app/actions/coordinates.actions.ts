'use server'

import { revalidatePath } from 'next/cache'
import type { CoordinateRoundInput, CoordinateRoundOutcome } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'

// roundId names the round: sending it again returns the first result instead of paying twice.
export async function finishCoordinateRoundAction(roundId: string, round: CoordinateRoundInput): Promise<CoordinateRoundOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.coordinates.finish(roundId, round, session.apiToken)
  revalidatePath('/trilha')
  revalidatePath('/treino')
  revalidatePath('/painel')
  return outcome
}
