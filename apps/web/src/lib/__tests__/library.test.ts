import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from '@chess-openings/domain'
import { arrangeLibrary, readingState, type LibraryBook } from '../library'

type Lang = 'pt' | 'en' | 'es'

const book = (
  slug: string,
  { side = 'white', done = 0, total = 15, language = 'pt', isTutorial = false }: Partial<{ side: 'white' | 'black' | null; done: number; total: number; language: Lang; isTutorial: boolean }> = {},
): LibraryBook => ({ slug, side, done, total, language, isTutorial })

const shelves = (catalog: LibraryBook[], locale: Lang = 'pt', continueSlug: string | null = null) =>
  arrangeLibrary(catalog, locale, continueSlug).map((shelf) => ({
    kind: shelf.kind,
    language: shelf.language,
    slugs: shelf.books.map((b) => b.slug),
  }))

describe('readingState', () => {
  it('should tell a course not opened, one being read and one finished apart', () => {
    expect(readingState({ done: 0, total: 15 })).toBe('new')
    expect(readingState({ done: 5, total: 15 })).toBe('reading')
    expect(readingState({ done: 15, total: 15 })).toBe('finished')
  })

  it('should not call an empty course finished', () => {
    expect(readingState({ done: 0, total: 0 })).toBe('new')
  })
})

describe('arrangeLibrary', () => {
  it('should shelve a fresh account by side, then the tutorial, then the other languages', () => {
    const catalog = [
      book('defesa-francesa', { side: 'black' }),
      book('primeiros-passos', { isTutorial: true, side: null, total: 10 }),
      book('caro-kann-exchange-variation', { language: 'en' }),
      book('caro-kann-variante-das-trocas'),
      book('abertura-do-bispo'),
    ]
    expect(shelves(catalog)).toEqual([
      { kind: 'white', language: 'pt', slugs: ['abertura-do-bispo', 'caro-kann-variante-das-trocas'] },
      { kind: 'black', language: 'pt', slugs: ['defesa-francesa'] },
      { kind: 'start', language: 'pt', slugs: ['primeiros-passos'] },
      { kind: 'language', language: 'en', slugs: ['caro-kann-exchange-variation'] },
    ])
  })

  it('should put the courses being read on a shelf of their own, first, and not repeat them below', () => {
    const catalog = [book('abertura-do-bispo', { done: 5 }), book('defesa-francesa', { side: 'black' }), book('caro-kann', { done: 2 })]
    expect(shelves(catalog)).toEqual([
      { kind: 'reading', language: 'pt', slugs: ['abertura-do-bispo', 'caro-kann'] },
      { kind: 'black', language: 'pt', slugs: ['defesa-francesa'] },
    ])
  })

  it('should open "keep reading" on the course the student studied last, then the furthest along', () => {
    const catalog = [book('a', { done: 1 }), book('b', { done: 9 }), book('c', { done: 4 })]
    expect(shelves(catalog, 'pt', 'a')[0].slugs).toEqual(['a', 'b', 'c'])
    expect(shelves(catalog, 'pt', null)[0].slugs).toEqual(['b', 'c', 'a'])
  })

  it('should compare progress as a share of the course, not a count of lessons', () => {
    const catalog = [book('long', { done: 6, total: 30 }), book('short', { done: 5, total: 10 })]
    expect(shelves(catalog)[0].slugs).toEqual(['short', 'long'])
  })

  it('should keep a course in another language on "keep reading" once started, with its language', () => {
    const catalog = [book('caro-kann-exchange-variation', { language: 'en', done: 3 }), book('abertura-do-bispo')]
    const [reading] = arrangeLibrary(catalog, 'pt', null)
    expect(reading.kind).toBe('reading')
    expect(reading.books.map((b) => b.slug)).toEqual(['caro-kann-exchange-variation'])
  })

  it('should leave a finished course on its side shelf, after the ones still to read', () => {
    const catalog = [book('a-done', { done: 15 }), book('b-new')]
    expect(shelves(catalog)).toEqual([{ kind: 'white', language: 'pt', slugs: ['b-new', 'a-done'] }])
  })

  it('should keep a started tutorial with the courses being read', () => {
    const catalog = [book('primeiros-passos', { isTutorial: true, side: null, done: 3, total: 10 }), book('abertura-do-bispo')]
    expect(shelves(catalog).map((s) => s.kind)).toEqual(['reading', 'white'])
  })

  it('should shelve a course whose side is unknown under "more courses"', () => {
    const catalog = [book('pago-sem-amostra', { side: null }), book('abertura-do-bispo')]
    expect(shelves(catalog)).toEqual([
      { kind: 'white', language: 'pt', slugs: ['abertura-do-bispo'] },
      { kind: 'more', language: 'pt', slugs: ['pago-sem-amostra'] },
    ])
  })

  it('should shelve the tutorials in the order a beginner takes them, a finished one after', () => {
    const fresh = [book(FUNDAMENTALS_SLUG, { isTutorial: true, side: null }), book(FIRST_STEPS_SLUG, { isTutorial: true, side: null, total: 10 })]
    expect(shelves(fresh)).toEqual([{ kind: 'start', language: 'pt', slugs: [FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG] }])
    const firstDone = [book(FUNDAMENTALS_SLUG, { isTutorial: true, side: null }), book(FIRST_STEPS_SLUG, { isTutorial: true, side: null, done: 10, total: 10 })]
    expect(shelves(firstDone)).toEqual([{ kind: 'start', language: 'pt', slugs: [FUNDAMENTALS_SLUG, FIRST_STEPS_SLUG] }])
  })

  it('should give each other language its own shelf, tutorial first, in a stable order', () => {
    const catalog = [
      book('defensa-francesa', { language: 'es', side: 'black' }),
      book('first-steps', { language: 'en', isTutorial: true, side: null }),
      book('french-defense', { language: 'en', side: 'black' }),
      book('bishops-opening', { language: 'en' }),
    ]
    expect(shelves(catalog)).toEqual([
      { kind: 'language', language: 'en', slugs: ['first-steps', 'bishops-opening', 'french-defense'] },
      { kind: 'language', language: 'es', slugs: ['defensa-francesa'] },
    ])
  })

  it('should follow the interface language: the Portuguese courses become the other language in English', () => {
    const catalog = [book('abertura-do-bispo'), book('bishops-opening', { language: 'en' })]
    expect(shelves(catalog, 'en')).toEqual([
      { kind: 'white', language: 'en', slugs: ['bishops-opening'] },
      { kind: 'language', language: 'pt', slugs: ['abertura-do-bispo'] },
    ])
  })

  it('should not depend on the order the API sends', () => {
    const catalog = [book('c'), book('a', { side: 'black' }), book('b')]
    expect(shelves([...catalog].reverse())).toEqual(shelves(catalog))
  })

  it('should give no shelves to an empty catalog', () => {
    expect(arrangeLibrary([], 'pt', null)).toEqual([])
  })
})
