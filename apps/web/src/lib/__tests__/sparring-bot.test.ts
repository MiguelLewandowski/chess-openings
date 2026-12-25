import { describe, it, expect } from 'vitest'
import {
  BOT_LEVELS,
  botLevel,
  chooseBotMove,
  collectCandidates,
  isBotLevelKey,
  isGameLevelKey,
  needsNetwork,
  networkTemperature,
  opponentKey,
  parseCandidateLine,
  scoreFromUci,
  seededRandom,
  slipRateAt,
  type Candidate,
} from '../sparring-bot'

const candidates: Candidate[] = [
  { move: 'e2e4', score: 30 },
  { move: 'd2d4', score: 25 },
  { move: 'g1f3', score: 20 },
  { move: 'a2a4', score: -150 },
]
const legalMoves = ['e2e4', 'd2d4', 'g1f3', 'a2a4', 'h2h4', 'b1a3']

function tally(level: { temperatureCp: number; slipRate: number }, trials = 4000, seed = 7) {
  const random = seededRandom(seed)
  const counts = new Map<string, number>()
  for (let i = 0; i < trials; i++) {
    const move = chooseBotMove({ candidates, legalMoves, level, random })!
    counts.set(move, (counts.get(move) ?? 0) + 1)
  }
  return (move: string) => (counts.get(move) ?? 0) / trials
}

describe('chooseBotMove', () => {
  it('should play the best candidate at zero temperature and no slips', () => {
    const share = tally({ temperatureCp: 0, slipRate: 0 })
    expect(share('e2e4')).toBe(1)
  })

  it('should pick worse candidates more often the higher the temperature, and a bad one rarely', () => {
    const cold = tally({ temperatureCp: 10, slipRate: 0 })
    const warm = tally({ temperatureCp: 200, slipRate: 0 })
    expect(cold('e2e4')).toBeGreaterThan(warm('e2e4'))
    expect(warm('a2a4')).toBeGreaterThan(cold('a2a4'))
    expect(warm('a2a4')).toBeLessThan(0.2)
  })

  it('should play a thoughtless move about as often as its slip rate says', () => {
    const share = tally({ temperatureCp: 0, slipRate: 0.3 })
    // Slips land on any legal move, the non-candidates included.
    const offList = share('h2h4') + share('b1a3')
    expect(offList).toBeGreaterThan(0.06)
    expect(offList).toBeLessThan(0.14)
  })

  it('should fall back to a legal move when the engine gave no candidate, and to nothing with no move', () => {
    expect(legalMoves).toContain(chooseBotMove({ candidates: [], legalMoves, level: { temperatureCp: 0, slipRate: 0 }, random: () => 0.5 }))
    expect(chooseBotMove({ candidates, legalMoves: [], level: { temperatureCp: 0, slipRate: 0 }, random: () => 0.5 })).toBeNull()
  })
})

describe('BOT_LEVELS', () => {
  it('should get steadier from the weakest level to the strongest', () => {
    for (let i = 1; i < BOT_LEVELS.length; i++) {
      expect(BOT_LEVELS[i].rating).toBeGreaterThan(BOT_LEVELS[i - 1].rating)
      expect(BOT_LEVELS[i].slipRate).toBeLessThanOrEqual(BOT_LEVELS[i - 1].slipRate)
      expect(BOT_LEVELS[i].temperatureCp).toBeLessThanOrEqual(BOT_LEVELS[i - 1].temperatureCp)
      expect(BOT_LEVELS[i].depth).toBeGreaterThanOrEqual(BOT_LEVELS[i - 1].depth)
    }
  })

  it('should fall back to the default level for an unknown key', () => {
    expect(botLevel('nope').key).toBe('l600')
  })
})

describe('reading the engine', () => {
  it('should read a MultiPV line and ignore bounds', () => {
    expect(parseCandidateLine('info depth 6 seldepth 7 multipv 2 score cp 18 nodes 7119 nps 48428 time 147 pv d2d4 g8f6 g1f3')).toEqual({
      depth: 6,
      index: 2,
      candidate: { move: 'd2d4', score: 18 },
    })
    expect(parseCandidateLine('info depth 6 multipv 1 score cp 18 lowerbound nodes 10 pv d2d4')).toBeNull()
    expect(parseCandidateLine('info string NNUE evaluation enabled')).toBeNull()
  })

  it('should rank a quick mate above a slow one, and being mated late above being mated soon', () => {
    expect(scoreFromUci('mate', 1)).toBeGreaterThan(scoreFromUci('mate', 3))
    expect(scoreFromUci('mate', 3)).toBeGreaterThan(scoreFromUci('cp', 900))
    expect(scoreFromUci('mate', -5)).toBeGreaterThan(scoreFromUci('mate', -1))
    expect(scoreFromUci('mate', -5)).toBeLessThan(scoreFromUci('cp', -900))
  })

  it('should keep the candidates of the deepest depth, best first', () => {
    const lines = [
      'info depth 1 seldepth 1 multipv 1 score cp 50 nodes 20 pv e2e4',
      'info depth 2 seldepth 2 multipv 1 score cp 22 nodes 90 pv e2e4 e7e5',
      'info depth 2 seldepth 2 multipv 2 score cp 35 nodes 90 pv d2d4 d7d5',
      'bestmove d2d4',
    ]
    expect(collectCandidates(lines)).toEqual([
      { move: 'd2d4', score: 35 },
      { move: 'e2e4', score: 22 },
    ])
  })
})

describe('who plays the turn', () => {
  const early = 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR b KQkq - 1 2'
  const late = 'r1bq1rk1/ppp2ppp/2n2n2/3p4/3P1B2/2N2N2/PPP2PPP/R2Q1RK1 b - - 1 11'

  it('gives the opening of every level to the network, with no random move', () => {
    for (const level of BOT_LEVELS) {
      expect(networkTemperature(early, level, true)).toBe(1)
      expect(slipRateAt(early, level)).toBe(0)
    }
  })

  it('leaves the rest to the engine below Gabi', () => {
    const network = BOT_LEVELS.filter((level) => networkTemperature(late, level, true) !== null).map((level) => level.name)
    expect(network).toEqual(['Gabi', 'Heitor'])
    expect(slipRateAt(late, botLevel('l600'))).toBe(botLevel('l600').slipRate)
  })

  it('does not take an endgame from a lesson for an opening', () => {
    expect(networkTemperature('8/5k2/8/4P3/4K3/8/8/8 w - - 0 1', botLevel('l400'), true)).toBeNull()
  })
})

describe('the light Bento', () => {
  it('is Bento with half of the moves at random, outside the list the student picks from', () => {
    const light = botLevel('l300')
    expect(light).toMatchObject({ key: 'l300', name: 'Bento', slipRate: 0.5, depth: botLevel('l400').depth })
    expect(opponentKey(light.key)).toBe('l400')
    expect(BOT_LEVELS).not.toContain(light)
    expect([isBotLevelKey('l300'), isGameLevelKey('l300'), isGameLevelKey('l600'), isGameLevelKey('x')]).toEqual([false, true, true, false])
  })
})

describe('Bento without the network', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  it('opens a free game on his own, and downloads nothing for it', () => {
    for (const key of ['l300', 'l400']) {
      expect(networkTemperature(start, botLevel(key), false)).toBeNull()
      expect(needsNetwork(botLevel(key), false)).toBe(false)
    }
    expect(networkTemperature(start, botLevel('l600'), false)).toBe(1)
  })

  it('still answers like people in a game that comes from a lesson', () => {
    expect(networkTemperature(start, botLevel('l400'), true)).toBe(1)
    expect(needsNetwork(botLevel('l400'), true)).toBe(true)
  })
})
