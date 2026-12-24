import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from '../TutorialSequence'
import { bySubject, deskBook, librarySubject, readingState, studentSide, type LibraryCourse } from '../LibrarySubject'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const ROOK_ENDING = '8/8/8/8/2k5/8/6R1/K6R w - - 0 1'

const book = (slug: string, over: Partial<LibraryCourse> = {}): LibraryCourse => ({
  slug,
  isTutorial: false,
  startFen: START,
  side: 'white',
  done: 0,
  total: 10,
  ...over,
})

const catalog = [
  book('finais-de-bispo-e-cavalo', { startFen: ROOK_ENDING }),
  book('defesa-francesa', { side: 'black' }),
  book(FUNDAMENTALS_SLUG, { isTutorial: true }),
  book('finais-que-todo-mundo-deveria-conhecer', { startFen: ROOK_ENDING }),
  book('sistema-londres'),
  book(FIRST_STEPS_SLUG, { isTutorial: true, startFen: null }),
  book('finais-de-torre-classicos', { startFen: ROOK_ENDING }),
]

describe('librarySubject', () => {
  it('puts a tutorial on the first shelf, whatever its board', () => {
    expect(librarySubject({ isTutorial: true, startFen: ROOK_ENDING, side: 'white' })).toBe('start')
  })

  it('puts a course that starts from a set-up position with the endgames, not with White', () => {
    expect(librarySubject({ isTutorial: false, startFen: ROOK_ENDING, side: 'white' })).toBe('endgames')
  })

  it('sorts an opening by the side the student plays; unknown side and start fen stay apart', () => {
    expect(librarySubject({ isTutorial: false, startFen: START, side: 'black' })).toBe('black')
    expect(librarySubject({ isTutorial: false, startFen: null, side: 'white' })).toBe('white')
    expect(librarySubject({ isTutorial: false, startFen: null, side: null })).toBe('other')
  })
})

describe('studentSide', () => {
  const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
  const move = (fen: string, isOpponentResponse: boolean) => ({ fen, isOpponentResponse })

  it("is the turn before the student's first move", () => {
    expect(studentSide(START, [move(BLACK_TO_MOVE, false)])).toBe('white')
    expect(studentSide(START, [move(BLACK_TO_MOVE, true), move(START, false)])).toBe('black')
  })

  it('is unknown in a line without a move of the student', () => {
    expect(studentSide(START, [])).toBeNull()
    expect(studentSide(START, [move(BLACK_TO_MOVE, true)])).toBeNull()
  })
})

describe('bySubject', () => {
  it('orders the shelves and their books the way a student takes them', () => {
    expect(bySubject(catalog).map((g) => [g.subject, g.books.map((b) => b.slug)])).toEqual([
      ['start', [FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG]],
      ['white', ['sistema-londres']],
      ['black', ['defesa-francesa']],
      ['endgames', ['finais-que-todo-mundo-deveria-conhecer', 'finais-de-torre-classicos', 'finais-de-bispo-e-cavalo']],
    ])
  })
})

describe('deskBook', () => {
  it('keeps the book studied last on the desk, else the furthest along', () => {
    const reading = [...catalog.slice(0, 4), book('sistema-londres', { done: 3 }), book(FIRST_STEPS_SLUG, { isTutorial: true, done: 9 })]
    expect(deskBook(reading, { continueSlug: 'sistema-londres', knowsMoves: false })?.slug).toBe('sistema-londres')
    expect(deskBook(reading, { continueSlug: null, knowsMoves: true })?.slug).toBe(FIRST_STEPS_SLUG)
  })

  it('offers how the pieces move to whoever does not know them yet', () => {
    expect(deskBook(catalog, { continueSlug: null, knowsMoves: false })?.slug).toBe(FIRST_STEPS_SLUG)
  })

  it('offers an opening, not a tutorial nor an endgame, to whoever already knows the moves', () => {
    expect(deskBook(catalog, { continueSlug: null, knowsMoves: true })?.slug).toBe('sistema-londres')
  })

  it('after a finished tutorial, offers the next one to a beginner', () => {
    const after = catalog.map((b) => (b.slug === FIRST_STEPS_SLUG ? { ...b, done: 10 } : b))
    expect(readingState(after.find((b) => b.slug === FIRST_STEPS_SLUG)!)).toBe('finished')
    expect(deskBook(after, { continueSlug: null, knowsMoves: false })?.slug).toBe(FUNDAMENTALS_SLUG)
  })
})

describe('deskBook, after the review', () => {
  it('keeps on the desk a course opened and left mid-lesson, with no lesson completed', () => {
    const started = [...catalog, book('abertura-do-bispo')]
    expect(deskBook(started, { continueSlug: 'defesa-francesa', knowsMoves: true })?.slug).toBe('defesa-francesa')
    expect(deskBook(started, { continueSlug: 'defesa-francesa', knowsMoves: false })?.slug).toBe('defesa-francesa')
  })

  it('does not keep a finished course on the desk because it was studied last', () => {
    const done = catalog.map((b) => (b.slug === 'defesa-francesa' ? { ...b, done: 10 } : b))
    expect(deskBook(done, { continueSlug: 'defesa-francesa', knowsMoves: true })?.slug).toBe('sistema-londres')
  })

  it("offers a book in the reader's language first", () => {
    const shelf = [
      book('abertura-do-bispo', { language: 'pt' }),
      book('caro-kann-exchange', { side: 'black', language: 'en' }),
      book(FIRST_STEPS_SLUG, { isTutorial: true, language: 'pt' }),
    ]
    expect(deskBook(shelf, { continueSlug: null, knowsMoves: true, locale: 'en' })?.slug).toBe('caro-kann-exchange')
    expect(deskBook(shelf, { continueSlug: null, knowsMoves: true, locale: 'pt' })?.slug).toBe('abertura-do-bispo')
  })

  it('treats a lesson completed in an opening as knowing the moves, without the cookie', () => {
    const shelf = catalog.map((b) => (b.slug === 'finais-de-torre-classicos' ? { ...b, done: 8, total: 8 } : b))
    expect(deskBook(shelf, { continueSlug: null, knowsMoves: false })?.slug).toBe('sistema-londres')
  })

  it('passes a finished course, on to the furthest along of the others', () => {
    const shelf = [book('finais', { startFen: ROOK_ENDING, done: 5, total: 5 }), book('abertura-do-bispo', { done: 1, total: 15 }), book('sistema-londres', { done: 2, total: 15 })]
    expect(deskBook(shelf, { continueSlug: 'finais', knowsMoves: false })?.slug).toBe('sistema-londres')
    expect(deskBook(shelf, { continueSlug: null, knowsMoves: false })?.slug).toBe('sistema-londres')
  })
})
