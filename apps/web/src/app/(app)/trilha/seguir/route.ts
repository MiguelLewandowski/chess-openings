import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { TRAIL_FROM_PARAM, TRAIL_PATH, trailFollowTarget, trailOptions } from '@/lib/trail'

// "Next step" clicked before the end screen could read the trail again: read it now (the lesson,
// the game or the puzzle is already saved) and go straight to the step: from the step the screen
// worked on (`passo`), never back to an earlier one while one is left after it. The trail page if
// the API does not answer.
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) redirect(loginPathFor(TRAIL_PATH))
  const trail = await apiClient.trail.progress(session.apiToken, trailOptions(await cookies(), session.userId)).catch(() => null)
  const fromStep = request.nextUrl.searchParams.get(TRAIL_FROM_PARAM)
  redirect(trail ? trailFollowTarget(trail, fromStep) : TRAIL_PATH)
}
