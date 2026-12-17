import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { TRAIL_PATH, trailNextHref, trailOptions } from '@/lib/trail'

// "Next step" clicked before the end screen could read the trail again: read it now (the lesson,
// the game or the puzzle is already saved) and go straight to the step. The trail page if the
// API does not answer.
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.redirect(new URL(loginPathFor(TRAIL_PATH), request.url))
  const trail = await apiClient.trail.progress(session.apiToken, trailOptions(await cookies(), session.userId)).catch(() => null)
  return NextResponse.redirect(new URL(trail ? trailNextHref(trail) : TRAIL_PATH, request.url))
}
