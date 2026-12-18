import {
  NO_QUICK_REVIEW_YET,
  quickReviewLessonFinished,
  quickReviewOffer,
  quickReviewOffered,
  type QuickReviewOffer,
  type QuickReviewState,
} from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { reviewHref } from '@/lib/today-plan'
import { reviewSession } from '@/lib/review-session'
import { safeNextPath } from '@/lib/safe-next-path'
import type { KeyValueStorage } from '@/lib/pending-completion'

// The "quick review" between lessons. When it shows is the domain's rule (QuickReview); here
// only where its state lives (this browser, per user), which cards it plays and the addresses
// that carry the run, so the review itself is the ordinary review page, recorded as any other.

export const QUICK_PARAM = 'relampago'
export const BACK_PARAM = 'volta'
const MAX_RUN = 3

// What the interlude can offer now: the cards of today's session not reviewed yet.
export function quickReviewQueue(due: DueReview[], reviewedToday: string[]): { dueToday: number; first: DueReview | null } {
  const done = new Set(reviewedToday)
  const open = due.filter((review) => !done.has(review.exercise.id))
  const { size } = reviewSession(open.length, reviewedToday.length)
  return { dueToday: size, first: size > 0 ? open[0] : null }
}

interface StoredState extends QuickReviewState {
  // The last lesson run counted, and what was decided for it: the same run asked again (a second
  // render) answers the same instead of counting twice.
  run?: string
  decision?: QuickReviewOffer
}

const keyFor = (userId: string) => `quick-review:${userId}`

function readStored(storage: KeyValueStorage | null, userId: string): StoredState {
  try {
    const raw = storage?.getItem(keyFor(userId))
    if (!raw) return { ...NO_QUICK_REVIEW_YET }
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return { ...NO_QUICK_REVIEW_YET }
    const v = value as Record<string, unknown>
    const decision = v.decision as QuickReviewOffer | undefined
    return {
      lastOfferAt: typeof v.lastOfferAt === 'string' ? v.lastOfferAt : null,
      lessonsSinceOffer: typeof v.lessonsSinceOffer === 'number' && v.lessonsSinceOffer >= 0 ? v.lessonsSinceOffer : 0,
      run: typeof v.run === 'string' ? v.run : undefined,
      decision: decision && typeof decision.show === 'boolean' && typeof decision.size === 'number' ? decision : undefined,
    }
  } catch {
    return { ...NO_QUICK_REVIEW_YET }
  }
}

export function readQuickReviewState(storage: KeyValueStorage | null, userId: string): QuickReviewState {
  const { lastOfferAt, lessonsSinceOffer } = readStored(storage, userId)
  return { lastOfferAt, lessonsSinceOffer }
}

// A lesson run (`runId`) was just saved: count it and decide whether the interlude shows. Shown
// counts as offered at once (played, skipped or the tab closed), so it never comes back sooner.
// Without storage (private mode) the interlude stays away: it could not respect its own pace.
export function decideQuickReview(
  storage: KeyValueStorage | null,
  userId: string,
  runId: string,
  dueToday: number,
  now: Date = new Date(),
): QuickReviewOffer {
  if (!storage) return { show: false, size: 0 }
  const stored = readStored(storage, userId)
  if (stored.run === runId && stored.decision) return stored.decision
  const counted = quickReviewLessonFinished(stored)
  const decision = quickReviewOffer({ dueToday, state: counted, now })
  const next = decision.show ? quickReviewOffered(counted, now.toISOString()) : counted
  try {
    storage.setItem(keyFor(userId), JSON.stringify({ ...next, run: runId, decision }))
  } catch {
    return { show: false, size: 0 }
  }
  return decision
}

export function browserLocalStorage(): KeyValueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

const withRun = (review: DueReview, left: number, back: string) =>
  `${reviewHref(review)}&${QUICK_PARAM}=${left}&${BACK_PARAM}=${encodeURIComponent(back)}`

export function quickReviewStart(first: DueReview, size: number, back: string): string {
  return withRun(first, size, back)
}

export interface QuickRun {
  // Cards left in the interlude, this one included.
  left: number
  back: string
}

export function parseQuickRun(search: { relampago?: string; volta?: string }): QuickRun | null {
  const left = Number.parseInt(search.relampago ?? '', 10)
  if (!Number.isFinite(left) || left < 1) return null
  return { left: Math.min(MAX_RUN, left), back: safeNextPath(search.volta, '/painel') }
}

// After a card of the interlude: the next due card while the interlude lasts, then back.
export function quickRunNext(run: QuickRun, next: DueReview | null): { url: string; left: number } {
  const left = run.left - 1
  if (left > 0 && next) return { url: withRun(next, left, run.back), left }
  return { url: run.back, left: 0 }
}
