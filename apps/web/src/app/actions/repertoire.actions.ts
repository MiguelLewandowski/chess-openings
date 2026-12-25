'use server'

import { revalidatePath } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import type { PieceColor, PuzzleRun, RatingBand, RepertoireAttemptOutcome, RepertoireMoveSource, RepertoireNext, RepertoirePage } from '@chess-openings/domain'
import { getLocale } from '@/i18n/server'
import { apiClient } from '@/lib/api-client'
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
export async function chooseBandAction(band: RatingBand): Promise<RepertoirePage | null> {
  try {
    const [session, language] = await Promise.all([getSession(), getLocale()])
    if (session) await apiClient.repertoire.chooseBand(band, session.apiToken)
    return await apiClient.repertoire.page({ band, language }, session?.apiToken)
  } catch (error) {
    unstable_rethrow(error)
    reportError('chooseBand', error)
    return null
  }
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
