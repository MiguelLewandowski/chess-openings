import {
  NO_QUICK_REVIEW_YET,
  quickReviewCards,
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

const movesOf = (review: DueReview) => review.exercise.studentMoves

// The order an interlude plays the due cards: the shortest first (see quickReviewCards).
export const shortestFirst = (due: DueReview[]): DueReview[] => [...due].sort((a, b) => movesOf(a) - movesOf(b))

// What the interlude can offer now: the short cards of today's session not reviewed yet.
// `playing` is the exercise of the page itself: the list was read before its run was saved, so a lesson whose
// own line was due would otherwise offer itself right after it was played.
export function quickReviewQueue(
  due: DueReview[],
  reviewedToday: string[],
  playing?: string,
): { dueToday: number; first: DueReview | null } {
  const done = new Set(reviewedToday)
  const open = due.filter((review) => !done.has(review.exercise.id) && review.exercise.id !== playing)
  const cards = quickReviewCards(open, movesOf).slice(0, reviewSession(open.length, reviewedToday.length).size)
  return { dueToday: cards.length, first: cards[0] ?? null }
}

interface StoredState extends QuickReviewState {
  // The last run decided and what was decided for it: the same run asked again answers the same.
  run?: string
  decision?: QuickReviewOffer
  // The last lesson counted: playing it again ("Refazer") is not a second lesson in a row.
  lesson?: string
}

const keyFor = (userId: string) => `quick-review:${userId}`

function parseStored(raw: string | null | undefined): StoredState {
  try {
    if (!raw) return { ...NO_QUICK_REVIEW_YET }
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return { ...NO_QUICK_REVIEW_YET }
    const v = value as Record<string, unknown>
    const decision = v.decision as QuickReviewOffer | undefined
    return {
      lastOfferAt: typeof v.lastOfferAt === 'string' ? v.lastOfferAt : null,
      lessonsSinceOffer: typeof v.lessonsSinceOffer === 'number' && v.lessonsSinceOffer >= 0 ? v.lessonsSinceOffer : 0,
      run: typeof v.run === 'string' ? v.run : undefined,
      lesson: typeof v.lesson === 'string' ? v.lesson : undefined,
      decision: decision && typeof decision.show === 'boolean' && typeof decision.size === 'number' ? decision : undefined,
    }
  } catch {
    return { ...NO_QUICK_REVIEW_YET }
  }
}

function readRaw(storage: KeyValueStorage | null, userId: string): string | null {
  try {
    return storage?.getItem(keyFor(userId)) ?? null
  } catch {
    return null
  }
}

export function readQuickReviewState(storage: KeyValueStorage | null, userId: string): QuickReviewState {
  const { lastOfferAt, lessonsSinceOffer } = parseStored(readRaw(storage, userId))
  return { lastOfferAt, lessonsSinceOffer }
}

// The page renders from a snapshot (useSyncExternalStore) and the decision is written in an
// effect: these tell the page when the stored value changed.
const listeners = new Set<() => void>()

export function subscribeQuickReview(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// The stored value as a string, so the snapshot only changes when the value does.
export function quickReviewSnapshot(storage: KeyValueStorage | null, userId: string): string | null {
  return readRaw(storage, userId)
}

// What was decided for this run, read from the snapshot; null until the effect decided.
export function quickReviewDecisionFor(raw: string | null, runId: string | null): QuickReviewOffer | null {
  if (!runId) return null
  const stored = parseStored(raw)
  return stored.run === runId && stored.decision ? stored.decision : null
}

export interface LessonRun {
  // The attempt (one saved practice run).
  runId: string
  // The lesson's practice exercise.
  lessonId: string
}

// A lesson run was just saved: count it (once per lesson in a row) and decide whether the
// interlude shows. Shown counts as offered at once (played, skipped or the tab closed), so it
// never comes back sooner. Without storage (private mode) the interlude stays away: it could not
// respect its own pace.
export function decideQuickReview(
  storage: KeyValueStorage | null,
  userId: string,
  { runId, lessonId }: LessonRun,
  dueToday: number,
  now: Date = new Date(),
): QuickReviewOffer {
  if (!storage) return { show: false, size: 0 }
  const stored = parseStored(readRaw(storage, userId))
  if (stored.run === runId && stored.decision) return stored.decision
  const counted = stored.lesson === lessonId ? stored : quickReviewLessonFinished(stored)
  const decision = quickReviewOffer({ dueToday, state: counted, now })
  const next = decision.show ? quickReviewOffered(counted, now.toISOString()) : counted
  try {
    storage.setItem(keyFor(userId), JSON.stringify({ lastOfferAt: next.lastOfferAt, lessonsSinceOffer: next.lessonsSinceOffer, run: runId, lesson: lessonId, decision }))
  } catch {
    return { show: false, size: 0 }
  }
  for (const listener of listeners) listener()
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

export interface LessonQuickReviewInput {
  userId: string
  isGuest: boolean
  // Opened as a review or a card (`?exercise=`), or as a step of the beginner trail.
  requested: boolean
  fromTrail: boolean
  due: DueReview[]
  reviewedToday: string[]
  // The exercise the page plays.
  playing: string
  // The lesson's own way on, where the interlude returns.
  back: string
}

// What a lesson page offers its end screen: nothing for a review, a card, a trail step or a guest
// (whose end screen invites them to keep the progress), and never the lesson just played.
export function lessonQuickReview(input: LessonQuickReviewInput): { userId: string; dueToday: number; first: DueReview; back: string } | undefined {
  if (input.requested || input.fromTrail || input.isGuest) return undefined
  const { dueToday, first } = quickReviewQueue(input.due, input.reviewedToday, input.playing)
  return first ? { userId: input.userId, dueToday, first, back: input.back } : undefined
}
