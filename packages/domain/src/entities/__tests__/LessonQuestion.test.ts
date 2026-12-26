import { describe, expect, it } from 'vitest'
import { lessonQuestions, type QuestionCard, type QuestionMove } from '../LessonQuestion'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const ONE_ANSWER = { also: [], miss: [] }
const MANY_ANSWERS = { also: [{ san: 'x', share: 0.5 }], miss: [] }

// White's moves m0, m2, m4... with the opponent's replies between them; the position after `mN` is
// "pN w - - 0 N".
const line = (shares: (number | null)[], alternatives: QuestionMove['alternatives'] = ONE_ANSWER): QuestionMove[] =>
  shares.flatMap((share, i) => [
    { id: id(2 * i), parentId: i === 0 ? null : id(2 * i - 1), fen: `${fenAfter(2 * i)} 0 ${i}`, isOpponentResponse: false, share, alternatives: share === null ? null : alternatives },
    { id: id(2 * i + 1), parentId: id(2 * i), fen: `${fenAfter(2 * i + 1)} 0 ${i}`, isOpponentResponse: true, share: 0.5, alternatives: null },
  ])
const id = (ply: number) => `m${String(ply).padStart(2, '0')}`
const fenAfter = (ply: number) => `p${ply} w - -`
const critical = (ply: number): QuestionCard => ({ cardKind: 'CRITICAL', initialFen: `${fenAfter(ply - 1)} 9 9` })

const ask = (moves: QuestionMove[], { knownMoves = 0, cards = [] as QuestionCard[] } = {}) =>
  lessonQuestions({ moves, initialFen: START, knownMoves, cards }).map(({ move }) => move.id)

describe('lessonQuestions', () => {
  it('should ask where the position has one answer, never the first move the student plays', () => {
    expect(ask(line([0.2, 0.3, 0.9, 0.4]))).toEqual(['m02', 'm06'])
    expect(ask(line([0.2, 0.3, 0.4], MANY_ANSWERS))).toEqual([])
  })

  it('should start after the known stretch, whose next move is shown too', () => {
    expect(ask(line([0.2, 0.6, 0.4, 0.5]), { knownMoves: 2 })).toEqual(['m04', 'm06'])
    // The stretch may end on the student's move: the next one of theirs is m04.
    expect(ask(line([0.2, 0.3, 0.6, 0.5]), { knownMoves: 3 })).toEqual(['m06'])
  })

  it('should ask the first new move when most players miss it, only after a known stretch', () => {
    expect(ask(line([0.8, 0.21, 0.9]), { knownMoves: 2 })).toEqual(['m02'])
    expect(ask(line([0.8, 0.5, 0.9]), { knownMoves: 2 })).toEqual([])
    expect(ask(line([0.8, 0.21, 0.9], MANY_ANSWERS), { knownMoves: 2 })).toEqual([])
    // Nobody measured it: a card alone does not say it is hard to find.
    expect(ask(line([0.8, null, 0.9]), { knownMoves: 2, cards: [critical(2)] })).toEqual([])
    expect(ask(line([0.21, 0.9]))).toEqual([])
  })

  it('should not take the opponent opening the line for the first move of the student', () => {
    const [first, ...rest] = line([0.1, 0.2, 0.3])
    expect(ask([{ ...first, isOpponentResponse: true }, { ...rest[0], isOpponentResponse: false, alternatives: ONE_ANSWER }, ...rest.slice(1)])).toEqual(['m02', 'm04'])
  })

  it('should keep three at most: the ones with a card, then the least found, in the order of the line', () => {
    expect(ask(line([0.5, 0.1, 0.4, 0.2, 0.3, 0.7]))).toEqual(['m02', 'm06', 'm08'])
    expect(ask(line([0.5, 0.1, 0.4, 0.2, 0.3, 0.7]), { cards: [critical(10)] })).toEqual(['m02', 'm06', 'm10'])
  })

  it('should ask what nobody measured only where the author wrote a card', () => {
    const moves = line([null, null, null])
    expect(ask(moves)).toEqual([])
    expect(ask(moves, { cards: [critical(4)] })).toEqual(['m04'])
    expect(ask(moves, { cards: [{ ...critical(4), cardKind: 'TRAP' }] })).toEqual([])
  })

  it('should ask, in a game played once, what the author wrote and nothing else', () => {
    const moves = line([0.1, null, 0.9, 0.2, null, null, null, null, null], MANY_ANSWERS)
    const played = (plies: number[]) => lessonQuestions({ moves, initialFen: START, knownMoves: 0, cards: plies.map((ply) => (ply === 0 ? { cardKind: 'CRITICAL', initialFen: null } : critical(ply))), playedOnce: true }).map(({ move }) => move.id)
    expect(played([])).toEqual([])
    // The first move too, and where other moves are as good.
    expect(played([0, 4])).toEqual(['m00', 'm04'])
    expect(played([2, 4, 6, 8, 10, 12, 14, 16])).toEqual(['m02', 'm04', 'm06', 'm08', 'm10', 'm12'])
  })

  it('should not let a card ask where other moves are as good', () => {
    expect(ask(line([0.2, 0.3], MANY_ANSWERS), { cards: [critical(2)] })).toEqual([])
    expect(ask(line([0.2, 0.3], MANY_ANSWERS).map((move) => ({ ...move, share: null })), { cards: [critical(2)] })).toEqual([])
  })

  it('should bring the card of the position with its text', () => {
    const card = { ...critical(2), description: 'O bispo ataca f7. Como continuar?' }
    expect(lessonQuestions({ moves: line([0.2, 0.3, 0.4]), initialFen: START, knownMoves: 0, cards: [card] })).toMatchObject([
      { move: { id: 'm02' }, card },
      { move: { id: 'm04' }, card: null },
    ])
  })

  it('should leave the variations out', () => {
    const variation: QuestionMove = { id: 'm99', parentId: 'm01', fen: 'v', isOpponentResponse: false, share: 0.1, alternatives: ONE_ANSWER }
    expect(ask([...line([0.2, 0.3]), variation])).toEqual(['m02'])
  })
})
