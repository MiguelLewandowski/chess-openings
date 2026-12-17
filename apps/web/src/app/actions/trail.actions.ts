'use server'

import { cookies } from 'next/headers'
import type { TrailProgress } from '@chess-openings/domain'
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
