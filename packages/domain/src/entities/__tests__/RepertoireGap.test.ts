import { describe, expect, it } from 'vitest'
import { STARTING_FEN } from '../LessonBranch'
import { positionKey } from '../GameStart'
import {
  becomesEssential,
  dataVolume,
  gapPawns,
  gapWeight,
  isEssential,
  opponentPawns,
  rankGaps,
  readRepertoire, sideToOpen,
  type PositionFrequency,
  type RepertoireGap,
} from '../RepertoireGap'

const START = positionKey(STARTING_FEN)

const counted = (key: string, moves: Record<string, [share: number, next: string]>, over: Partial<PositionFrequency> = {}): [string, PositionFrequency] => [
  key,
  { key, games: 1_000_000, cost: null, moves: Object.entries(moves).map(([san, [share, next]]) => ({ san, games: share * 1_000_000, next })), ...over },
]
const gap = (over: Partial<RepertoireGap>): RepertoireGap => ({ key: 'k', line: ['d4'], moveNumber: 1, reach: 0.1, cost: 0, games: 1_000_000, ...over })

// Lichess, blitz to classical, read on 25/12/2026; the costs come from the cloud evaluations of the
// same day. The London with White and the French with Black.
const EXAMPLES = {
  // 21.7% x (0.3 + 0.227) = 0.217 x 0.527
  d4: gap({ key: 'd4', line: ['d4'], reach: 0.21659, cost: 0.227 }),
  // 3.37% x (0.3 + 0.322) = 0.0337 x 0.622
  g6: gap({ key: 'g6', line: ['d4', 'g6'], reach: 0.0337, cost: 0.322 }),
  // 3.76% x (0.3 + 0.198) = 0.0376 x 0.498
  e6: gap({ key: 'e6', line: ['d4', 'd5', 'Bf4', 'Nc6', 'e3', 'e6'], reach: 0.0376, cost: 0.198 }),
  // Up to 1000: 4.75% x (0.3 + 0.268) = 0.0475 x 0.568
  nc6: gap({ key: 'nc6', line: ['d4', 'Nc6'], reach: 0.0475, cost: 0.268 }),
  // Above 1800: 4.19% x (0.3 + 0.010) = 0.0419 x 0.310
  c5: gap({ key: 'c5', line: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5'], reach: 0.0419, cost: 0.01 }),
  // 1000 to 1400: 2.33% x (0.3 + 0.542) = 0.0233 x 0.842
  benoni: gap({ key: 'benoni', line: ['d4', 'c5'], reach: 0.0233, cost: 0.542 }),
}

describe('gapWeight', () => {
  it('should match the five examples worked out by hand', () => {
    expect(gapWeight(EXAMPLES.d4)).toBeCloseTo(0.114, 3)
    expect(gapWeight(EXAMPLES.g6)).toBeCloseTo(0.021, 3)
    expect(gapWeight(EXAMPLES.e6)).toBeCloseTo(0.0187, 4)
    expect(gapWeight(EXAMPLES.nc6)).toBeCloseTo(0.027, 3)
    expect(gapWeight(EXAMPLES.c5)).toBeCloseTo(0.013, 3)
  })

  it('should count the chance alone where nobody evaluated the position', () => {
    expect(gapWeight({ reach: 0.1, cost: null })).toBeCloseTo(0.03, 10)
  })
})

describe('rankGaps', () => {
  it('should put the more expensive one first when the chances are close', () => {
    expect(rankGaps([EXAMPLES.e6, EXAMPLES.g6, EXAMPLES.d4]).map((g) => g.key)).toEqual(['d4', 'g6', 'e6'])
  })

  it('should keep what is not essential behind, even when it weighs more', () => {
    expect(gapWeight(EXAMPLES.benoni)).toBeGreaterThan(gapWeight(EXAMPLES.e6))
    expect(rankGaps([EXAMPLES.benoni, EXAMPLES.e6]).map((g) => g.key)).toEqual(['e6', 'benoni'])
  })

  it('should let the essential but easy one come last among the essential', () => {
    expect(isEssential(EXAMPLES.c5)).toBe(true)
    expect(rankGaps([EXAMPLES.c5, EXAMPLES.nc6]).map((g) => g.key)).toEqual(['nc6', 'c5'])
  })

  it('should leave out what is rarer than 1 in 100 and break a tie by what comes first', () => {
    const late = gap({ key: 'late', line: ['d4', 'd5', 'c4'] })
    expect(rankGaps([late, gap({ key: 'early' }), gap({ key: 'rare', reach: 0.0099 })]).map((g) => g.key)).toEqual(['early', 'late'])
  })
})

describe('readRepertoire', () => {
  const answer = (san: string, next: string) => ({ san, next })

  it('should start from the first move of who has nothing yet', () => {
    const white = readRepertoire({ color: 'white', depth: 4, frequencies: new Map(), answers: new Map() })
    expect(white.ready).toEqual([1, 0, 0, 0, 0])
    expect(white.gaps).toMatchObject([{ key: START, line: [], moveNumber: 1, reach: 1 }])

    const frequencies = new Map([counted(START, { e4: [0.66424, 'e4'], d4: [0.21659, 'd4'], a4: [0.001, 'a4'] })])
    const black = readRepertoire({ color: 'black', depth: 4, frequencies, answers: new Map() })
    expect(black.gaps.map(({ line, reach }) => [line.join(' '), reach])).toEqual([['e4', 0.66424], ['d4', 0.21659]])
  })

  it('should follow the answers and stop at what has none', () => {
    const frequencies = new Map([
      counted(START, { e4: [0.66424, 'e4'], d4: [0.21659, 'd4'] }),
      counted('e4 e6', { d4: [0.33033, 'e4 e6 d4'], Nf3: [0.35495, 'e4 e6 Nf3'] }),
    ])
    const answers = new Map([['e4', answer('e6', 'e4 e6')], ['e4 e6 d4', answer('d5', 'french')]])
    const { ready, gaps, chosen, uncounted } = readRepertoire({ color: 'black', depth: 2, frequencies, answers })
    expect(ready[1]).toBeCloseTo(0.66424, 5)
    // 0.66424 x 0.33033
    expect(ready[2]).toBeCloseTo(0.21942, 5)
    expect(gaps.map((g) => [g.line.join(' '), g.moveNumber])).toEqual([['e4 e6 Nf3', 2], ['d4', 1]])
    expect(chosen.map((moves) => [...moves])).toEqual([[], [['e6', 'e4']], [['d5', 'e4 e6 d4']]])
    expect(uncounted).toEqual([])
  })

  it('should add up the move orders that meet in a position', () => {
    // 1.d4 d5 2.Bf4: 2...Nc6 3.e3 e6 is 0.54776 x 0.36489 x 0.11749 = 0.0235, 1 in 43. The same
    // position by 2...e6 3.e3 Nc6 brings the rest.
    const frequencies = new Map([
      counted('d4', { d5: [0.54776, 'd4 d5'] }),
      counted('d4 d5 Bf4', { Nc6: [0.36489, 'Nc6'], e6: [0.1551, 'e6'] }),
      counted('Nc6 e3', { e6: [0.11749, 'both'] }),
      counted('e6 e3', { Nc6: [0.168, 'both'] }),
    ])
    const answers = new Map([
      [START, answer('d4', 'd4')],
      ['d4 d5', answer('Bf4', 'd4 d5 Bf4')],
      ['Nc6', answer('e3', 'Nc6 e3')],
      ['e6', answer('e3', 'e6 e3')],
    ])
    const { gaps } = readRepertoire({ color: 'white', depth: 4, frequencies, answers })
    const both = gaps.find((g) => g.key === 'both')
    expect(both?.line.join(' ')).toBe('d4 d5 Bf4 Nc6 e3 e6')
    expect(both?.moveNumber).toBe(4)
    expect(both?.reach).toBeCloseTo(0.0235 + 0.0143, 3)
  })

  it('should say where nobody counted instead of guessing', () => {
    const answers = new Map([[START, answer('d4', 'd4')]])
    const few = new Map([counted('d4', { d5: [0.5, 'd4 d5'] }, { games: 99 })])
    expect(readRepertoire({ color: 'white', depth: 3, frequencies: new Map(), answers }).uncounted).toEqual(['d4'])
    expect(readRepertoire({ color: 'white', depth: 3, frequencies: few, answers })).toMatchObject({ gaps: [], uncounted: ['d4'], ready: [1, 1, 0, 0] })
  })
})

describe('dataVolume', () => {
  it('should follow the limits of the page', () => {
    expect([0, 99, 100, 999, 1000].map(dataVolume)).toEqual(['too-few', 'too-few', 'few', 'few', 'enough'])
  })
})

describe('becomesEssential', () => {
  it('should list what is common above and is not here', () => {
    const here = [EXAMPLES.d4, gap({ key: 'nf6', reach: 0.0253 })]
    const above = [EXAMPLES.d4, gap({ key: 'nf6', reach: 0.0465 }), EXAMPLES.benoni]
    expect(becomesEssential(here, above).map((g) => g.key)).toEqual(['nf6'])
  })
})

describe('the pawns', () => {
  // The French course against players of 1000 to 1400, all the games with Black.
  const french = [1, 0.6642, 0.5812, 0.4942, 0.3449]

  it('should climb one square for each move that is ready', () => {
    expect(opponentPawns(french)).toEqual([4, 4, 4, 4, 4, 4, 3, 3, 3, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0])
    expect(opponentPawns([1, 1, 0.4])).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])
  })

  it('should point at the ones an answer moves', () => {
    const { pawns, climbs } = gapPawns(french, EXAMPLES.d4)
    expect([pawns, climbs]).toEqual([[13, 14, 15, 16], true])
    const after = opponentPawns([1, french[1] + EXAMPLES.d4.reach, ...french.slice(2)])
    expect(pawns.map((p) => after[p] - opponentPawns(french)[p])).toEqual([1, 1, 1, 1])
  })

  it('should still point at one when the gap is rarer than an opponent', () => {
    expect(gapPawns([1, 1, 0.81], gap({ moveNumber: 2, reach: 0.0337 }))).toEqual({ pawns: [16], climbs: false })
  })

  it('should not run past the last opponent', () => {
    expect(gapPawns([1, 1], gap({ moveNumber: 1, reach: 0 }))).toEqual({ pawns: [], climbs: false })
  })
})

describe('sideToOpen', () => {
  const side = (started: boolean, reach?: number) => ({ started, gap: reach === undefined ? undefined : { reach, cost: 0.2 } })

  it('should open on the side the student already plays', () => {
    // The French against 1.d4, though who has no first move with White meets that in every game.
    expect(sideToOpen({ white: side(false, 1), black: side(true, 0.21659) })).toBe('black')
    expect(sideToOpen({ white: side(true, 0.0337), black: side(false, 0.66424) })).toBe('white')
  })

  it('should move on to the other side when that one has no hole', () => {
    expect(sideToOpen({ white: side(true), black: side(false, 0.66424) })).toBe('black')
    expect(sideToOpen({ white: side(false, 1), black: side(true) })).toBe('white')
  })

  it('should start with Black who has nothing, and with the heavier hole who has both', () => {
    expect(sideToOpen({ white: side(false, 1), black: side(false, 0.66424) })).toBe('black')
    expect(sideToOpen({ white: side(true, 0.0337), black: side(true, 0.21659) })).toBe('black')
    expect(sideToOpen({ white: side(true, 0.3), black: side(true, 0.21659) })).toBe('white')
  })
})
