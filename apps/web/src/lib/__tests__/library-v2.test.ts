import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from '@chess-openings/domain'
import { bySubject, nextBook, subjectOf, type SubjectBook } from '../library-v2'

const book = (
  slug: string,
  { side = 'white', done = 0, total = 10, isTutorial = false, endgame = false }: Partial<Pick<SubjectBook, 'side' | 'done' | 'total' | 'isTutorial' | 'endgame'>> = {},
): SubjectBook => ({ slug, side, done, total, language: 'pt', isTutorial, endgame })

const catalog = [
  book('finais-de-bispo-e-cavalo', { endgame: true }),
  book('defesa-francesa', { side: 'black' }),
  book(FUNDAMENTALS_SLUG, { isTutorial: true }),
  book('finais-que-todo-mundo-deveria-conhecer', { endgame: true }),
  book('sistema-londres'),
  book(FIRST_STEPS_SLUG, { isTutorial: true }),
  book('finais-de-torre-classicos', { endgame: true }),
]

describe('library by subject (prototype)', () => {
  it('puts the endgame books on their own shelf, not on the White one', () => {
    expect(subjectOf(book('finais-de-torre-classicos', { endgame: true, side: 'white' }))).toBe('endgames')
  })

  it('orders subjects and books the way a student takes them', () => {
    expect(bySubject(catalog).map((g) => [g.subject, g.books.map((b) => b.slug)])).toEqual([
      ['start', [FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG]],
      ['white', ['sistema-londres']],
      ['black', ['defesa-francesa']],
      ['endgames', ['finais-que-todo-mundo-deveria-conhecer', 'finais-de-torre-classicos', 'finais-de-bispo-e-cavalo']],
    ])
  })

  it('offers the book read last, else the first one not started', () => {
    const reading = [...catalog.slice(0, 4), book('sistema-londres', { done: 3 }), book(FIRST_STEPS_SLUG, { isTutorial: true, done: 9 })]
    expect(nextBook(reading, 'sistema-londres')?.slug).toBe('sistema-londres')
    expect(nextBook(reading, null)?.slug).toBe(FIRST_STEPS_SLUG)
    expect(nextBook(catalog, null)?.slug).toBe(FIRST_STEPS_SLUG)
  })
})
