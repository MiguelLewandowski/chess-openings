import type { Language } from './Language'
import { isReviewDue } from './UserProgress'
import type { ReviewCardKind, ReviewDeck, ReviewDeckCourse } from '../read-models/review-deck.read-model'

// What comes back for review by itself: a lesson's line and its Trap cards. A Critical card asks
// for a move the lesson's own line already asks for, so a date of its own would only charge the
// same move twice; it stays in the lesson, as practice.
export function comesBackForReview<K extends DeckCard['cardKind']>(cardKind: K): cardKind is Exclude<K, 'CRITICAL'> {
  return cardKind !== 'CRITICAL'
}

// One card of the deck as the query reads it.
export interface DeckCard {
  cardKind: 'CRITICAL' | 'TRAP' | null
  nextReview: Date
  opening: { slug: string; name: string; language: Language }
}

const emptyKinds = (): ReviewDeckCourse['kinds'] => ({
  LINE: { total: 0, due: 0 },
  TRAP: { total: 0, due: 0 },
})

const earliest = (current: string | null, date: Date): string =>
  current === null || date.getTime() < Date.parse(current) ? date.toISOString() : current

export function buildReviewDeck(cards: readonly DeckCard[], now: Date): ReviewDeck {
  const bySlug = new Map<string, ReviewDeckCourse>()
  let due = 0
  let total = 0
  let nextReview: string | null = null

  for (const card of cards) {
    const { cardKind } = card
    if (!comesBackForReview(cardKind)) continue
    total += 1
    const { slug, name, language } = card.opening
    const course = bySlug.get(slug) ?? { slug, name, language, total: 0, due: 0, nextReview: null, kinds: emptyKinds() }
    const kind: ReviewCardKind = cardKind ?? 'LINE'
    const isDue = isReviewDue(card.nextReview, now)
    course.total += 1
    course.kinds[kind].total += 1
    if (isDue) {
      course.due += 1
      course.kinds[kind].due += 1
      due += 1
    } else {
      course.nextReview = earliest(course.nextReview, card.nextReview)
      nextReview = earliest(nextReview, card.nextReview)
    }
    bySlug.set(slug, course)
  }

  const courses = [...bySlug.values()].sort((a, b) => b.due - a.due || b.total - a.total || a.name.localeCompare(b.name))
  return { total, due, nextReview, courses }
}
