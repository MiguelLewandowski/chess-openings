import { STARTING_FEN, positionKey } from '@chess-openings/domain'
import { describe, expect, it } from 'vitest'
import { readCourse } from '../course'
import { averageCost, evaluatePosition, worthEvaluating } from '../repertoire/evaluate'
import { addWalk, countPositions, courseAnswers, fenAfter } from '../repertoire/walk'
import { ENGLISH_PGN, FakeEngine } from './helpers'

const fen = (line: string) => line.split(' ').filter(Boolean).reduce(fenAfter, STARTING_FEN)
const key = (line: string) => positionKey(fen(line))

// Shares in games out of 1000; a position that is not here has 10 games.
function counter(played: Record<string, Record<string, number>>) {
  const byKey = new Map(Object.entries(played).map(([line, moves]) => [key(line), moves]))
  const asked: string[] = []
  const count = async (at: string) => {
    asked.push(positionKey(at))
    const moves = byKey.get(positionKey(at))
    return moves ? { total: 1000, moves: Object.entries(moves).map(([san, games]) => ({ san, games })) } : { total: 10, moves: [] }
  }
  return { count, asked }
}

describe('countPositions', () => {
  it('should follow the course and stop at what is rarer than 1 in 100', async () => {
    const { count, asked } = counter({ '': { e4: 600, d4: 200 }, d4: { d5: 900, f5: 20, a5: 9 } })
    const found = await countPositions({ color: 'w', depth: 2, book: new Map([[key(''), 'd4']]), count })
    expect([...found.keys()]).toEqual([key(''), key('d4'), key('d4 d5'), key('d4 f5')])
    expect(asked).toHaveLength(4)
    expect(found.get(key('d4'))).toMatchObject({ studentToMove: false, games: 1000, moves: [{ san: 'd5', games: 900, next: key('d4 d5') }, { san: 'f5' }, { san: 'a5' }] })
  })

  it('should add up the orders of moves that meet in one position', async () => {
    const { count } = counter({
      '': { d4: 500 },
      d4: { d5: 80, e6: 100 },
      'd4 d5': { Bf4: 1000 },
      'd4 e6': { Bf4: 1000 },
      'd4 d5 Bf4': { e6: 80 },
      'd4 e6 Bf4': { d5: 60 },
    })
    const book = new Map([[key(''), 'd4'], [key('d4 d5'), 'Bf4'], [key('d4 e6'), 'Bf4']])
    // 0.64% + 0.6%: neither order alone would be counted.
    expect((await countPositions({ color: 'w', depth: 3, book, count })).has(key('d4 d5 Bf4 e6'))).toBe(true)
  })

  it('should try the common choices of who has no course, and only what is 1 in 30 after them', async () => {
    const { count } = counter({ '': { e4: 600, c4: 20, a3: 5 }, e4: { e5: 500, c6: 90 }, 'e4 e5': { Nf3: 900, Nc3: 60, a3: 20 }, c4: { e5: 900 } })
    const found = await countPositions({ color: 'b', depth: 2, book: new Map(), count })
    // c4 (1 in 50) is a gap worth showing, not a tree worth growing; c6 (9%) is not a likely choice.
    expect([...found.keys()]).toEqual(['', 'e4', 'c4', 'e4 e5', 'e4 e5 Nf3', 'e4 e5 Nc3'].map(key))
  })
})

describe('countPositions, by the orders of moves of one repertoire', () => {
  const walk = async (played: Record<string, Record<string, number>>) => countPositions({ color: 'w', depth: 4, book: new Map(), count: counter(played).count })

  it('should add them up without a course too', async () => {
    // Bf4 against both ...d5 and ...e6: 2% + 2% is 1 in 25, and neither order alone is 1 in 30.
    const found = await walk({
      '': { d4: 1000 },
      d4: { d5: 100, e6: 100 },
      'd4 d5': { Bf4: 900 },
      'd4 e6': { Bf4: 900 },
      'd4 d5 Bf4': { e6: 200 },
      'd4 e6 Bf4': { d5: 200 },
    })
    expect(found.has(key('d4 d5 Bf4 e6'))).toBe(true)
  })

  it('should not add up what different choices get to', async () => {
    // Against 1.d4 d5 it is 2.Bf4 or 2.Nf3, never both: the same 2% of the games.
    const found = await walk({
      '': { d4: 1000 },
      d4: { d5: 1000 },
      'd4 d5': { Bf4: 500, Nf3: 500 },
      'd4 d5 Bf4': { e6: 100 },
      'd4 d5 Nf3': { e6: 100 },
      'd4 d5 Bf4 e6': { Nf3: 1000 },
      'd4 d5 Nf3 e6': { Bf4: 1000 },
      'd4 d5 Bf4 e6 Nf3': { a6: 200 },
    })
    expect(found.has(key('d4 d5 Bf4 e6 Nf3'))).toBe(true)
    expect(found.has(key('d4 d5 Bf4 e6 Nf3 a6'))).toBe(false)
  })
})

describe('countPositions, by what the page offers', () => {
  it('should go on from a move few choose when the page offers it', async () => {
    const { count } = counter({ '': { e4: 600, c4: 40 }, e4: { e5: 900 }, c4: { e5: 900 } })
    const walk = async (offered?: (at: string) => string[]) => [...(await countPositions({ color: 'w', depth: 2, book: new Map(), count, offered })).keys()]
    expect(await walk()).toEqual(['', 'e4', 'e4 e5'].map(key))
    expect(await walk((at) => (at === key('') ? ['c4'] : []))).toEqual(['', 'e4', 'c4', 'e4 e5', 'c4 e5'].map(key))
  })
})

describe('addWalk', () => {
  it('should keep asking the student about a position that both colours get to, in any order of walks', async () => {
    const { count } = counter({ '': { e4: 1000 }, e4: { e5: 1000 } })
    const [white, black] = await Promise.all((['w', 'b'] as const).map((color) => countPositions({ color, depth: 2, book: new Map(), count })))
    expect([white, black].map((walk) => walk.get(key('e4'))?.studentToMove)).toEqual([false, true])
    for (const walks of [[white, black], [black, white]]) {
      const table = new Map<string, { studentToMove: boolean }>()
      for (const walk of walks) for (const [id, position] of walk) addWalk(table, id, position)
      expect(['', 'e4', 'e4 e5'].map((line) => table.get(key(line))?.studentToMove)).toEqual([true, true, true])
    }
  })
})

describe('courseAnswers', () => {
  it('should be what the lines ask of the student', () => {
    expect([...courseAnswers(readCourse(ENGLISH_PGN))]).toEqual([
      [key(''), 'c4'],
      [key('c4 e5'), 'g3'],
      [key('c4 e5 g3 Nf6'), 'Bg2'],
    ])
  })
})

describe('evaluatePosition', () => {
  const line = (cp: number, ...san: string[]) => ({ san, cp, mate: null })

  it('should measure each move against the best, from the side that plays', async () => {
    const at = fen('d4')
    const best = new FakeEngine({ [at]: { source: 'x', depth: 1, lines: [line(20, 'd5', 'c4'), line(35, 'e6', 'e4')] } })
    const engine = new FakeEngine({ [fen('d4 e5')]: { source: 'x', depth: 1, lines: [line(109, 'dxe5', 'Nc6')] } })
    const answers = await evaluatePosition(at, ['d5', 'e5', 'a5'], { best, engine })
    expect(answers.map(({ san, loss, reply }) => [san, loss, reply])).toEqual([['d5', 0, 'c4'], ['e6', 0.15, 'e4'], ['e5', 0.89, 'dxe5']])
    // a5 has no evaluation: it is left out, not taken for good.
    expect(engine.calls).toEqual([fen('d4 e5'), fen('d4 a5')])
  })

  it('should take a move the cloud repeats only once', async () => {
    const at = fen('d4')
    const best = new FakeEngine({ [at]: { source: 'x', depth: 1, lines: [line(20, 'd5', 'c4'), line(35, 'e6', 'e4'), line(36, 'e6', 'c4')] } })
    const answers = await evaluatePosition(at, ['d5', 'e6'], { best, engine: new FakeEngine({}) })
    expect(answers.map(({ san, loss, reply }) => [san, loss, reply])).toEqual([['d5', 0, 'c4'], ['e6', 0.15, 'e4']])
  })

  it('should say nothing about a position nobody evaluated', async () => {
    expect(await evaluatePosition(fen('d4'), ['d5'], { best: new FakeEngine({}), engine: new FakeEngine({}) })).toEqual([])
  })
})

describe('averageCost', () => {
  const moves = [{ san: 'd5', games: 80, next: 'x' }, { san: 'e5', games: 10, next: 'y' }, { san: 'a5', games: 10, next: 'z' }]

  it('should weigh each move by its games and count a blunder as 3 at most', () => {
    // (80 × 0.1 + 10 × 3 + 10 × 1) / 100
    expect(averageCost({ games: 100, moves }, new Map([['d5', 0.1], ['e5', 7], ['a5', 1]]))).toBe(0.48)
  })

  it('should be unknown when too few of the games were evaluated', () => {
    expect(averageCost({ games: 100, moves }, new Map([['e5', 1], ['a5', 1]]))).toBeNull()
  })

  it('should not evaluate what hardly anybody plays', () => {
    expect(worthEvaluating({ games: 100, moves: [...moves, { san: 'h5', games: 0, next: 'w' }] })).toEqual(['d5', 'e5', 'a5'])
  })
})
