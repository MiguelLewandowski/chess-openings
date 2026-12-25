'use server'

import { revalidatePath } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import type { GamePlatform, PieceColor, PuzzleRun, RatingBand, RatingBandSource, RepertoireAttemptOutcome, RepertoireClimb, RepertoireGames, RepertoireMoveSource, RepertoireNext, RepertoirePage } from '@chess-openings/domain'
import { getLocale } from '@/i18n/server'
import { apiClient } from '@/lib/api-client'
import { callPlatform, type PlatformCall } from '@/lib/platform-call'
import { reportError } from '@/lib/report-error'
import { createSession, getSession } from '@/lib/session'
import { sessionOf } from '@/lib/session-of'
import { apiErrorStatus } from '@/lib/sparring'

export type KeepResult = { ok: true; page: RepertoirePage } | { ok: false; reason: 'failed' | 'too-many-guests' }

export interface Choice {
  color: PieceColor
  line: string[]
  move: string
  source: RepertoireMoveSource
  band: RatingBand
}

// Keeps the answer and brings the page again with it. A visitor becomes a guest here, and only here:
// looking at the page creates nobody. Nothing is revalidated: that would draw the route again, and
// once the guest exists the same address is another route (lib/public-page-path), without what the
// screen was showing.
export async function keepAnswerAction({ band, ...choice }: Choice): Promise<KeepResult> {
  try {
    const [token, language] = await Promise.all([tokenOrGuest(band), getLocale()])
    await apiClient.repertoire.keep(choice, token)
    return { ok: true, page: await apiClient.repertoire.page({ band, language }, token) }
  } catch (error) {
    unstable_rethrow(error)
    reportError('keepAnswer', error)
    return { ok: false, reason: apiErrorStatus(error) === 429 ? 'too-many-guests' : 'failed' }
  }
}

async function tokenOrGuest(band: RatingBand): Promise<string> {
  const session = await getSession()
  if (session) return session.apiToken
  const auth = await apiClient.auth.guest()
  await createSession(sessionOf(auth))
  // What they picked on the page before having where to keep it.
  await apiClient.repertoire.chooseBand(band, auth.token)
  return auth.token
}

// The page measured against other opponents. Null when there was no answer.
export async function chooseBandAction(band: RatingBand, source: RatingBandSource = 'CHOSEN'): Promise<RepertoirePage | null> {
  try {
    const [session, language] = await Promise.all([getSession(), getLocale()])
    if (session) await apiClient.repertoire.chooseBand(band, session.apiToken, source)
    return await apiClient.repertoire.page({ band, language }, session?.apiToken)
  } catch (error) {
    unstable_rethrow(error)
    reportError('chooseBand', error)
    return null
  }
}

// What the student's public games say. Only read: the page confirms each thing before keeping it.
export async function readGamesAction(platform: GamePlatform, username: string): Promise<PlatformCall<RepertoireGames>> {
  const session = await getSession()
  return callPlatform(() => apiClient.repertoire.games(platform, username, session?.apiToken))
}

// What became common for who just moved up. Null for a visitor, who has no band to move up from.
export async function climbAction(from: RatingBand): Promise<RepertoireClimb | null> {
  const session = await getSession()
  return session && apiClient.repertoire.climb(from, session.apiToken)
}

// The page open on one of the positions with no answer. Null when there was no answer.
export async function openGapAction(line: string[], band: RatingBand): Promise<RepertoirePage | null> {
  const [session, language] = await Promise.all([getSession(), getLocale()])
  return apiClient.repertoire.page({ band, language, at: line }, session?.apiToken)
}

// The next move due, asked from the board without reloading the page.
export async function nextOwnMoveAction(): Promise<RepertoireNext | null> {
  const session = await getSession()
  return session && apiClient.repertoire.next(session.apiToken)
}

// attemptId names the answer: sending it again returns the first result instead of paying twice.
export async function answerOwnMoveAction(moveId: string, run: PuzzleRun, attemptId: string): Promise<RepertoireAttemptOutcome | null> {
  const session = await getSession()
  if (!session) return null
  const outcome = await apiClient.repertoire.attempt(moveId, run, attemptId, session.apiToken)
  revalidatePath('/painel')
  return outcome
}
