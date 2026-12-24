import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { openingStart } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { playHref } from '@/lib/sparring'
import { DEFAULT_BOT_LEVEL } from '@/lib/sparring-bot'

// "Play this opening": one click starts the game. Asked for only on the click, so the lesson and
// the course page pay nothing for it, and the game gets its own address: position, side, opponent.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, session] = await Promise.all([params, getSession()])
  const start = openingStart(slug)
  if (!start) redirect('/play')
  // A visitor, or the API out of reach: the first opponent.
  const level = session ? await apiClient.sparring.opponent(session.apiToken).then((o) => o.level).catch(() => DEFAULT_BOT_LEVEL) : DEFAULT_BOT_LEVEL
  const lessonId = request.nextUrl.searchParams.get('licao') ?? undefined
  redirect(playHref({ fen: start.fen, color: start.color, level, lessonId, from: `/openings/${slug}` }))
}
