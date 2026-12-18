import type { ReviewSession } from '@/lib/review-session'

// The headline of the deck page: what the student can do with their cards today.
export type DeckHeadline =
  | { kind: 'empty' }
  | { kind: 'today'; size: number; later: number }
  // Today's quota is reviewed, but cards are still due: they wait for the next days.
  | { kind: 'session-done'; later: number }
  | { kind: 'nothing'; nextReview: string | null }

export function deckHeadline(total: number, session: ReviewSession, nextReview: string | null): DeckHeadline {
  if (total === 0) return { kind: 'empty' }
  if (session.size > 0) return { kind: 'today', size: session.size, later: session.later }
  if (session.later > 0) return { kind: 'session-done', later: session.later }
  return { kind: 'nothing', nextReview }
}
