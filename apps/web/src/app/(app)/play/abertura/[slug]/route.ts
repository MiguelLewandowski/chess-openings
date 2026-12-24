import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { fenAfter, playHref } from '@/lib/sparring'
import { DEFAULT_BOT_LEVEL } from '@/lib/sparring-bot'

// "Play this opening": one click starts the game. The API draws the branch on the click, among the
// ones the student has studied, and the game gets its own address: position, side, opponent.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, session] = await Promise.all([params, getSession()])
  const lessonId = request.nextUrl.searchParams.get('licao') ?? undefined
  const token = session?.apiToken
  const [start, level] = await Promise.all([
    apiClient.openings.gameStart(slug, lessonId, token).catch(() => null),
    token ? apiClient.sparring.opponent(token).then((o) => o.level).catch(() => DEFAULT_BOT_LEVEL) : DEFAULT_BOT_LEVEL,
  ])
  const fen = start && fenAfter(start.line)
  if (!fen) redirect('/play')
  redirect(playHref({ fen, color: start.color, level, lessonId, from: `/openings/${encodeURIComponent(slug)}` }))
}
