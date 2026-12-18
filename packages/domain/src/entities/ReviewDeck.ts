import type { Language } from './Language'
import type { ReviewCardKind, ReviewDeck, ReviewDeckCourse } from '../read-models/review-deck.read-model'

// One card of the deck as the query reads it.
export interface DeckCard {
  cardKind: 'CRITICAL' | 'TRAP' | null
  nextReview: Date
  opening: { slug: string; name: string; language: Language }
}

const emptyKinds = (): ReviewDeckCourse['kinds'] => ({
  LINE: { total: 0, due: 0 },
  CRITICAL: { total: 0, due: 0 },
  TRAP: { total: 0, due: 0 },
})

const earliest = (current: string | null, date: Date): string =>
  current === null || date.getTime() < Date.parse(current) ? date.toISOString() : current

export function buildReviewDeck(cards: readonly DeckCard[], now: Date): ReviewDeck {
  const bySlug = new Map<string, ReviewDeckCourse>()
  let due = 0
  let nextReview: string | null = null

  for (const card of cards) {
    const { slug, name, language } = card.opening
    const course = bySlug.get(slug) ?? { slug, name, language, total: 0, due: 0, nextReview: null, kinds: emptyKinds() }
    const kind: ReviewCardKind = card.cardKind ?? 'LINE'
    const isDue = card.nextReview.getTime() <= now.getTime()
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
  return { total: cards.length, due, nextReview, courses }
}
