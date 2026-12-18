// The "quick review" interlude: a few due cards offered between lessons, as Duolingo slips a
// review into the path. It never blocks (the student can always skip it) and it must not nag, so
// it comes at most once per cooldown and, after the first one, only every few lessons in a row.
// Pure rule: the web keeps the state (per browser) and only shows what this decides.

export const QUICK_REVIEW_MAX_CARDS = 3
export const QUICK_REVIEW_COOLDOWN_MINUTES = 10
// Lessons finished in a row between two interludes. The first one comes after the first lesson.
export const QUICK_REVIEW_LESSONS_BETWEEN = 2

export interface QuickReviewState {
  // When the last interlude was shown (played or skipped), ISO; null before the first one.
  lastOfferAt: string | null
  // Lessons finished since then.
  lessonsSinceOffer: number
}

export const NO_QUICK_REVIEW_YET: QuickReviewState = { lastOfferAt: null, lessonsSinceOffer: 0 }

export interface QuickReviewInput {
  // Cards the student can still review today (the day's session, see the web's review session).
  dueToday: number
  state: QuickReviewState
  now: Date
}

export interface QuickReviewOffer {
  show: boolean
  // Cards in the interlude, 1 to QUICK_REVIEW_MAX_CARDS; 0 when it is not shown.
  size: number
}

const HIDDEN: QuickReviewOffer = { show: false, size: 0 }

export function quickReviewOffer({ dueToday, state, now }: QuickReviewInput): QuickReviewOffer {
  if (dueToday <= 0) return HIDDEN
  const offeredAt = state.lastOfferAt ? Date.parse(state.lastOfferAt) : Number.NaN
  const neverOffered = Number.isNaN(offeredAt)
  const lessonsNeeded = neverOffered ? 1 : QUICK_REVIEW_LESSONS_BETWEEN
  if (state.lessonsSinceOffer < lessonsNeeded) return HIDDEN
  if (!neverOffered) {
    const minutes = (now.getTime() - offeredAt) / 60_000
    // A time in the future (the clock was changed) does not hold the interlude back forever.
    if (minutes >= 0 && minutes < QUICK_REVIEW_COOLDOWN_MINUTES) return HIDDEN
  }
  return { show: true, size: Math.min(QUICK_REVIEW_MAX_CARDS, dueToday) }
}

export function quickReviewLessonFinished(state: QuickReviewState): QuickReviewState {
  return { ...state, lessonsSinceOffer: state.lessonsSinceOffer + 1 }
}

// Shown and then played or skipped: either way the cooldown and the lesson count start again.
export function quickReviewOffered(_state: QuickReviewState, at: string): QuickReviewState {
  return { lastOfferAt: at, lessonsSinceOffer: 0 }
}
