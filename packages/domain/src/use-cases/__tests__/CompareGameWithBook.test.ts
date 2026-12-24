import { describe, expect, it, vi } from 'vitest'
import { BROUGHT_BACK_LIMIT, CompareGameWithBook } from '../CompareGameWithBook'
import { AnswerKnowsMoves } from '../AnswerKnowsMoves'
import { bookDeparture, bookMovesOf, type BookLesson, type GamePly } from '../../entities/GameBook'

const now = new Date('2026-12-15T15:00:00Z')

// Positions are only compared, so the test writes them as the moves that reach them. "~" marks a
// position reached by another order of moves.
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
function game(...sans: string[]): GamePly[] {
  let at = START
  return sans.map((entry, i) => {
    const [san, landsOn] = entry.split('~')
    const before = at
    at = landsOn ?? `${at}/${san}`
    return { before, after: at, san, byStudent: i % 2 === 0, number: Math.floor(i / 2) + 1 }
  })
}

function lesson(line: string[], extra: Partial<BookLesson> & { also?: string[] } = {}): BookLesson {
  const { also = [], ...rest } = extra
  const moves = game(...line)
    .filter((p) => p.byStudent)
    .map(({ before, after, san }) => ({ before, after, san, also: also.map((s) => ({ san: s, share: 0.2 })), main: true }))
  return { exerciseId: `ex-${line.join('-')}`, order: 1, studied: true, open: true, moves, ...rest }
}

const bishop = ['e4', 'e5', 'Bc4', 'Nf6', 'd3']

describe('bookDeparture', () => {
  it('should name the move at which the student left a line already studied', () => {
    expect(bookDeparture(game('e4', 'e5', 'Bc4', 'Nf6', 'Nc3', 'Bc5'), [lesson(bishop)])).toMatchObject({ kind: 'left', ply: 4, number: 3, played: 'Nc3', book: 'd3' })
  })

  it('should tell a move as good as the book apart: nothing was forgotten', () => {
    expect(bookDeparture(game('e4', 'e5', 'Bc4', 'Nf6', 'Nc3'), [lesson(bishop, { also: ['Nc3'] })])).toMatchObject({ kind: 'also', played: 'Nc3', book: 'd3' })
  })

  it('should say nothing when the opponent leaves first, or the line ends', () => {
    expect(bookDeparture(game('e4', 'c5', 'Nf3', 'd6', 'd4'), [lesson(bishop)])).toBeNull()
    expect(bookDeparture(game(...bishop, 'Bc5', 'Nf3'), [lesson(bishop)])).toBeNull()
  })

  it('should not take another opening for a slip', () => {
    expect(bookDeparture(game('d4', 'd5', 'c4'), [lesson(bishop)])).toBeNull()
  })

  it('should count the first move of a game that starts inside the opening', () => {
    expect(bookDeparture(game('e4', 'e5', 'Bc4', 'Nf6', 'Nc3').slice(4), [lesson(bishop)])).toMatchObject({ kind: 'left', ply: 0, played: 'Nc3' })
  })

  it('should follow any course that knows the position, and a line reached by another order', () => {
    const vienna = lesson(['e4', 'e5', 'Nc3', 'Nf6', 'f4'])
    expect(bookDeparture(game('e4', 'e5', 'Nc3', 'Nf6', 'f4'), [lesson(bishop), vienna])).toBeNull()
    expect(bookDeparture(game('e4', 'e5', 'd3', 'Nf6', `Bc4~${START}/e4/e5/Bc4/Nf6/d3`), [lesson(bishop), lesson(['e4', 'e5', 'd3'])])).toBeNull()
  })

  it('should charge nothing for a lesson not done yet, and be silent about one that is closed', () => {
    const played = game('e4', 'e5', 'Bc4', 'Nf6', 'Nc3')
    expect(bookDeparture(played, [lesson(bishop, { studied: false, order: 4 })])).toMatchObject({ kind: 'unstudied', lesson: { order: 4 } })
    expect(bookDeparture(played, [lesson(bishop, { studied: false, open: false })])).toBeNull()
  })
})

describe('bookMovesOf', () => {
  it('should pair each move of the student with the position it answers, the first child being the book', () => {
    const move = (id: string, parentId: string | null, san: string, isOpponentResponse = false) => ({ id, parentId, san, fen: `after-${id} w - - 0 1`, isOpponentResponse, also: [] })
    const moves = bookMovesOf('start w - - 0 1', [move('1', null, 'e4'), move('2', '1', 'e5', true), move('3', '2', 'Bc4'), move('4', '2', 'Nf3')])
    expect(moves.map(({ before, san, main }) => [before, san, main])).toEqual([
      ['start w - -', 'e4', true],
      ['after-2 w - -', 'Bc4', true],
      ['after-2 w - -', 'Nf3', false],
    ])
  })
})

describe('CompareGameWithBook', () => {
  const make = ({ due = new Date('2027-01-20T03:00:00Z') as Date | null, waiting = 0, lessons = [lesson(bishop)] } = {}) =>
    new CompareGameWithBook({
      findLessons: vi.fn().mockResolvedValue(lessons),
      findNextReview: vi.fn().mockResolvedValue(due),
      countBroughtBack: vi.fn().mockResolvedValue(waiting),
    })
  const left = { userId: 'u', player: 'white' as const, plies: game('e4', 'e5', 'Bc4', 'Nf6', 'Nc3') }

  it('should bring a forgotten line back tomorrow', async () => {
    const result = await make().execute(left, now)
    expect(result?.comesBack).toEqual({ exerciseId: 'ex-e4-e5-Bc4-Nf6-d3', nextReview: new Date('2026-12-16T03:00:00Z') })
  })

  it('should never put off a line that was due sooner', async () => {
    const due = new Date('2026-12-14T03:00:00Z')
    expect((await make({ due }).execute(left, now))?.comesBack?.nextReview).toEqual(due)
  })

  it('should tell the move and leave the schedule alone when it is as good, or when enough lines wait', async () => {
    expect(await make({ lessons: [lesson(bishop, { also: ['Nc3'] })] }).execute(left, now)).toMatchObject({ kind: 'also', comesBack: null })
    expect(await make({ waiting: BROUGHT_BACK_LIMIT }).execute(left, now)).toMatchObject({ kind: 'left', comesBack: null })
  })

  it('should answer nothing for a game inside the book', async () => {
    expect(await make().execute({ ...left, plies: game(...bishop) }, now)).toBeNull()
  })
})

describe('AnswerKnowsMoves', () => {
  const make = (current: 'library' | 'trail' | null) => {
    const saveKnowsMoves = vi.fn().mockResolvedValue(undefined)
    return { saveKnowsMoves, answer: new AnswerKnowsMoves({ findKnowsMoves: vi.fn().mockResolvedValue(current), saveKnowsMoves }) }
  }

  it('should keep the answer, and let the one given on the trail stand', async () => {
    const first = make(null)
    await first.answer.execute('u', 'library')
    expect(first.saveKnowsMoves).toHaveBeenCalledWith('u', 'library')

    const later = make('library')
    await later.answer.execute('u', 'trail')
    expect(later.saveKnowsMoves).toHaveBeenCalledWith('u', 'trail')

    const onTrail = make('trail')
    await onTrail.answer.execute('u', 'library')
    expect(onTrail.saveKnowsMoves).not.toHaveBeenCalled()
  })
})
