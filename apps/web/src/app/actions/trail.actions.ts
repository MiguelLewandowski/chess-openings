'use server'

import { cookies } from 'next/headers'
import type { KnowsMoves, TrailProgress } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { trailOptions } from '@/lib/trail'

// The trail read again after something was saved (a lesson, a game, a puzzle), so its end
// screen can name the next step. Null without a session or an answer: the screen keeps its way
// to the trail.
export async function trailProgressAction(): Promise<TrailProgress | null> {
  const session = await getSession()
  if (!session) return null
  return apiClient.trail.progress(session.apiToken, trailOptions(await cookies(), session.userId)).catch(() => null)
}

// The answer stays in the browser's cookie too, so a failure here only means that another device
// may ask once more.
export async function answerKnowsMovesAction(from: KnowsMoves): Promise<void> {
  const session = await getSession()
  if (session) await apiClient.trail.knowsMoves(from, session.apiToken).catch(() => undefined)
}
