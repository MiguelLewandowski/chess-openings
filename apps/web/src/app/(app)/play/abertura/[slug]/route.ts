import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { drawOpeningStart, hasOpeningStart } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { fenAfter, playHref } from '@/lib/sparring'
import { DEFAULT_BOT_LEVEL } from '@/lib/sparring-bot'

// "Play this opening": one click starts the game. The branch is drawn on the click, among the ones
// the student has studied, and the game gets its own address: position, side, opponent.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, session] = await Promise.all([params, getSession()])
  if (!hasOpeningStart(slug)) redirect('/play')
  const token = session?.apiToken
  // The API out of reach still leaves a game to play: any branch, the first opponent.
  const [opening, level] = await Promise.all([
    apiClient.openings.findBySlug(slug, token).catch(() => null),
    token ? apiClient.sparring.opponent(token).then((o) => o.level).catch(() => DEFAULT_BOT_LEVEL) : DEFAULT_BOT_LEVEL,
  ])
  const studied = (opening?.track.branches ?? []).filter((branch) => branch.lessons.some((lesson) => lesson.state === 'DONE')).map((branch) => branch.branch)
  const start = drawOpeningStart(slug, { studied, replies: opening?.replies ?? {} }, Math.random)
  const fen = start && fenAfter(start.line)
  if (!fen) redirect('/play')
  const lessonId = request.nextUrl.searchParams.get('licao') ?? undefined
  redirect(playHref({ fen, color: start.color, level, lessonId, from: `/openings/${slug}` }))
}
