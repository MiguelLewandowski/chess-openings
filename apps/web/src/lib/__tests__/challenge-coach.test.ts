import { describe, expect, it } from 'vitest'
import { adviseMove } from '../challenge-coach'
import { gameAfterMove, gameAfterReply, rivalReply } from '../challenge-game'
import { moveByHand } from '../challenge-proof'

const TERMS = { goal: 'mate', rival: 'defends', limit: 15 } as const

function dice(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

// Follows the arrow on every move; the number of moves it took, or how it went wrong.
function followArrows(start: string, rival: 'defends' | 'random', random: () => number) {
  const student = start.split(' ')[1] as 'w' | 'b'
  const seen: string[] = []
  let fen = start
  for (let moves = 1; moves <= 30; moves++) {
    const arrow = adviseMove(TERMS, fen, seen)
    if (!arrow) return 'no arrow'
    const move = moveByHand(fen, arrow.from, arrow.to)
    if (!move) return `impossible: ${arrow.from}${arrow.to}`
    seen.push(move.after)
    const state = gameAfterMove({ ...TERMS, limit: 99 }, move, moves)
    if (state !== 'on') return state === 'won' ? moves : state
    const reply = rivalReply(move.after, rival, random)
    if (gameAfterReply(TERMS, reply, student) !== 'on') return 'piece lost'
    fen = reply.fen
  }
  return 'too long'
}

describe('the arrow in a game to the mate', () => {
  it.each([
    ['two rooks', '8/8/8/4k3/7R/8/8/K5R1 w - - 0 1'],
    ['the queen', '8/8/8/4k3/8/8/8/3QK3 w - - 0 1'],
    ['the queen, playing black', '3qk3/8/8/8/4K3/8/8/8 b - - 0 1'],
  ])('mates in 15 moves with %s, whatever the king does', (_, fen) => {
    for (let seed = 1; seed <= 6; seed++) expect(followArrows(fen, seed % 2 ? 'defends' : 'random', dice(seed * 7919))).toBeLessThanOrEqual(15)
  }, 30_000)

  it('has nothing to say where it is not sure', () => {
    expect(adviseMove(TERMS, '8/8/8/4k3/8/8/8/2B1KN2 w - - 0 1', [])).toBeNull()
  })
})

describe('the arrow in the other games', () => {
  it('pushes the pawn, and takes what is free', () => {
    expect(adviseMove({ goal: 'promote', rival: 'still', limit: 8 }, '7k/8/8/P7/8/8/8/K7 w - - 0 1', [])).toMatchObject({ from: 'a5', to: 'a6' })
    expect(adviseMove({ goal: 'capture-all', rival: 'still', limit: 8 }, '7k/8/8/n7/8/7p/8/R3K2R w - - 0 1', [])).toMatchObject({ from: 'a1', to: 'a5' })
  })
})
