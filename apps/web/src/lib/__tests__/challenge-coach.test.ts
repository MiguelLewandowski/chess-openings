import { describe, expect, it } from 'vitest'
import type { PlayGoal, PlayRival } from '@chess-openings/domain'
import { adviseMove } from '@chess-openings/domain/play/arrow'
import { gameAfterMove, gameAfterReply, rivalReply } from '../challenge-game'
import { moveByHand } from '../challenge-proof'

// The clock stands still, so that a busy machine gives the same arrows as a free one: what stops
// the search is then the number of positions.
const STILL = () => 0

function dice(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

// Follows the arrow on every move; the moves played, or how it went wrong.
function followArrows(goal: PlayGoal, rival: PlayRival, start: string, random: () => number) {
  const student = start.split(' ')[1] as 'w' | 'b'
  const seen: string[] = []
  const played: string[] = []
  for (let fen = start; seen.length < 30; ) {
    const arrow = adviseMove({ goal, rival }, fen, seen, STILL)
    if (!arrow) return 'no arrow'
    const move = moveByHand(fen, arrow.from, arrow.to)
    if (!move) return `impossible: ${arrow.from}${arrow.to}`
    seen.push(move.after)
    played.push(move.san)
    const state = gameAfterMove({ goal, rival, limit: 99 }, move, seen.length)
    if (state !== 'on') return state === 'won' ? played : state
    const reply = rivalReply(move.after, rival, random)
    if (gameAfterReply({ goal }, reply, student) !== 'on') return 'piece lost'
    fen = reply.fen
  }
  return 'too long'
}

describe('the arrow leads to the goal, within the limit', () => {
  it.each<[string, PlayGoal, PlayRival, number, string]>([
    ['two rooks', 'mate', 'defends', 6, '8/8/8/3k4/8/8/8/R3K2R w - - 0 1'],
    ['two rooks, playing black', 'mate', 'defends', 6, 'r3k2r/8/8/8/3K4/8/8/8 b - - 0 1'],
    ['two queens', 'mate', 'defends', 6, '4k3/8/8/8/8/8/8/2QQK3 w - - 0 1'],
    ['the queen and the king', 'mate', 'defends', 10, '8/8/8/4k3/8/8/8/3QK3 w - - 0 1'],
    ['a king that wanders', 'mate', 'random', 15, '8/8/8/4k3/8/8/8/3QK3 w - - 0 1'],
    ['a guarded last rank', 'mate', 'defends', 4, '1r2r1k1/5ppp/8/8/8/8/4R3/4R1K1 w - - 0 1'],
    ['a fork', 'capture-all', 'defends', 3, 'q3k3/8/8/3N4/8/8/8/4K3 w - - 0 1'],
    ['a rook among defended pieces', 'capture-all', 'defends', 12, '4k3/1p4p1/8/3n4/8/8/3R4/4K3 w - - 0 1'],
    ['a knight and three pawns', 'capture-all', 'still', 8, '7k/8/8/6p1/4p3/2p5/8/1N5K w - - 0 1'],
    ['a king in front of the pawns', 'promote', 'defends', 6, '8/8/8/3k2P1/8/8/5P1P/6RK w - - 0 1'],
    ['three pawns', 'promote', 'defends', 10, '4k3/8/8/8/8/8/PPP5/4K3 w - - 0 1'],
    ['pawns on both sides', 'promote', 'random', 12, '4k3/pppp4/8/8/8/8/4PPPP/4K3 w - - 0 1'],
  ])('%s', (_, goal, rival, limit, fen) => {
    for (let seed = 1; seed <= 4; seed++) {
      const played = followArrows(goal, rival, fen, dice(seed * 7919))
      expect(played).toBeInstanceOf(Array)
      expect(played.length).toBeLessThanOrEqual(limit)
    }
  }, 60_000)
})

describe('the arrow teaches the ladder', () => {
  it.each(['8/8/4k3/R7/1R6/8/8/6K1 w - - 0 1', '8/8/8/5k2/8/8/4R3/K2R4 w - - 0 1', '8/8/8/4k3/7R/8/8/K5R1 w - - 0 1'])('one check after another, the king at home: %s', (fen) => {
    const played = followArrows('mate', 'defends', fen, dice(7))
    expect(played).toBeInstanceOf(Array)
    for (const san of played) expect(san).toMatch(/^R.*[+#]$/)
  }, 30_000)
})

describe('when there is no arrow', () => {
  it('has nothing to say where it is not sure', () => {
    // Not enough to mate with, by any way it knows.
    expect(adviseMove({ goal: 'mate', rival: 'defends' }, '8/8/8/4k3/8/8/8/2B1KN2 w - - 0 1', [], STILL)).toBeNull()
    // A king alone does not catch a queen.
    expect(adviseMove({ goal: 'capture-all', rival: 'defends' }, '8/8/4k3/3q4/8/8/4K3/8 w - - 0 1', [], STILL)).toBeNull()
  })

  it('still answers when the time is over at once', () => {
    let now = 0
    expect(adviseMove({ goal: 'mate', rival: 'defends' }, '8/8/8/4k3/7R/8/8/K5R1 w - - 0 1', [], () => (now += 10))).not.toBeNull()
  })
})
