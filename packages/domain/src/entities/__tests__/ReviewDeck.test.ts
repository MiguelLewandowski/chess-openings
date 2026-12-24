import { describe, expect, it } from 'vitest'
import { buildReviewDeck, type DeckCard } from '../ReviewDeck'

const now = new Date('2026-12-17T15:00:00Z')
const card = (slug: string, cardKind: DeckCard['cardKind'], nextReview: string, name = slug): DeckCard => ({
  cardKind,
  nextReview: new Date(nextReview),
  opening: { slug, name, language: 'pt' },
})

describe('buildReviewDeck', () => {
  it('is empty without cards', () => {
    expect(buildReviewDeck([], now)).toEqual({ total: 0, due: 0, nextReview: null, courses: [] })
  })

  it('counts every card that comes back and the ones due by now, per course and per kind', () => {
    const deck = buildReviewDeck(
      [
        card('caro-kann', null, '2026-12-16T10:00:00Z', 'Caro-Kann'),
        card('caro-kann', 'TRAP', '2026-12-17T15:00:00Z', 'Caro-Kann'),
        card('caro-kann', 'TRAP', '2026-12-20T10:00:00Z', 'Caro-Kann'),
        card('bispo', null, '2026-12-25T10:00:00Z', 'Abertura do Bispo'),
      ],
      now,
    )
    expect(deck.total).toBe(4)
    expect(deck.due).toBe(2)
    expect(deck.nextReview).toBe('2026-12-20T10:00:00.000Z')
    const caro = deck.courses.find((c) => c.slug === 'caro-kann')
    expect(caro).toMatchObject({ name: 'Caro-Kann', language: 'pt', total: 3, due: 2, nextReview: '2026-12-20T10:00:00.000Z' })
    expect(caro?.kinds).toEqual({ LINE: { total: 1, due: 1 }, TRAP: { total: 2, due: 1 } })
    expect(deck.courses.find((c) => c.slug === 'bispo')).toMatchObject({ total: 1, due: 0, nextReview: '2026-12-25T10:00:00.000Z' })
  })

  it('leaves the Critical cards out: their moves are already asked by the lesson line', () => {
    const deck = buildReviewDeck([card('bispo', null, '2026-12-01T00:00:00Z'), card('bispo', 'CRITICAL', '2026-12-01T00:00:00Z'), card('londres', 'CRITICAL', '2026-12-01T00:00:00Z')], now)
    expect(deck).toMatchObject({ total: 1, due: 1 })
    expect(deck.courses.map((c) => c.slug)).toEqual(['bispo'])
  })

  it('lists the course with the most cards due first, then the biggest, then by name', () => {
    const deck = buildReviewDeck(
      [
        card('b', null, '2026-12-30T00:00:00Z'),
        card('b', null, '2026-12-30T00:00:00Z'),
        card('a', null, '2026-12-30T00:00:00Z'),
        card('c', null, '2026-12-30T00:00:00Z'),
        card('d', null, '2026-12-01T00:00:00Z'),
      ],
      now,
    )
    expect(deck.courses.map((c) => c.slug)).toEqual(['d', 'b', 'a', 'c'])
  })
})
