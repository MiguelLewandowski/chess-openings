import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { gameAfterMove, gameAfterReply, mateNow, rivalReply, type GameState } from '../challenge-game'
import { moveByHand } from '../challenge-proof'

const hand = (fen: string, from: string, to: string) => moveByHand(fen, from, to)!
const first = () => 0
const MATE = { goal: 'mate', rival: 'defends', limit: 15 } as const

describe('how a game to a goal stands', () => {
  it.each<[string, Parameters<typeof gameAfterMove>[0], string, string, string, number, GameState]>([
    ['a mate wins, on the last move too', MATE, '7k/8/6K1/8/8/8/8/1Q6 w - - 0 1', 'b1', 'b8', 15, 'won'],
    ['a king with no move draws', MATE, '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'f1', 'f7', 1, 'stalemate'],
    ['the moves end', MATE, '8/8/8/3k4/8/8/1Q6/4K3 w - - 0 1', 'b2', 'b3', 15, 'limit'],
    ['the game goes on', MATE, '8/8/8/3k4/8/8/1Q6/4K3 w - - 0 1', 'b2', 'b4', 14, 'on'],
    ['a pawn arrives', { goal: 'promote', rival: 'still', limit: 8 }, '7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7', 'a8', 5, 'won'],
    ['the last piece is taken', { goal: 'capture-all', rival: 'still', limit: 8 }, '7k/8/8/8/p7/8/8/R3K3 w - - 0 1', 'a1', 'a4', 1, 'won'],
    ['one is left', { goal: 'capture-all', rival: 'still', limit: 8 }, '7k/8/8/n7/p7/8/8/R3K3 w - - 0 1', 'a1', 'a4', 1, 'on'],
    ['a rival that stands still only passes', { goal: 'capture-all', rival: 'still', limit: 8 }, '7k/8/6K1/8/8/p7/8/5Q2 w - - 0 1', 'f1', 'f7', 1, 'on'],
  ])('%s', (_, terms, fen, from, to, moves, state) => {
    expect(gameAfterMove(terms, hand(fen, from, to), moves)).toBe(state)
  })

  it('ends when there is nothing left to win with', () => {
    const after = (goal: 'mate' | 'promote', fen: string) => gameAfterReply({ goal }, { fen, move: null }, 'w')
    expect(after('mate', '8/8/8/3k4/8/8/8/4K3 w - - 0 1')).toBe('spent')
    expect(after('promote', '8/8/8/3k4/8/8/8/R3K3 w - - 0 1')).toBe('spent')
    expect(after('mate', '8/8/8/3k4/8/8/1Q6/4K3 w - - 0 1')).toBe('on')
  })

  it('stops when the king takes a piece', () => {
    expect(gameAfterReply({ goal: 'mate' }, rivalReply('8/8/8/8/4Q3/3k4/8/R6K b - - 0 1', 'defends', first), 'w')).toBe('taken')
  })
})

describe('the rival', () => {
  it('stands still unless it is in check', () => {
    expect(rivalReply('7k/8/8/p7/8/8/8/R3K3 b - - 3 4', 'still', first)).toEqual({ fen: '7k/8/8/p7/8/8/8/R3K3 w - - 0 5', move: null })
    expect(rivalReply('R6k/8/8/p7/8/8/8/4K3 b - - 3 4', 'still', first).move?.piece).toBe('k')
  })

  it('takes the most valuable piece, or walks to the centre', () => {
    expect(rivalReply('8/8/8/8/2N1Q3/3k4/8/7K b - - 0 1', 'defends', first).move?.san).toBe('Kxe4')
    expect(rivalReply('k7/8/8/8/8/8/8/1Q5K b - - 0 1', 'defends', first).move?.san).toBe('Ka7')
  })

  it('always answers with a legal position', () => {
    let fen = '8/8/8/3k4/8/8/1Q6/4K3 w - - 0 1'
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 40; i++) {
      const chess = new Chess(fen)
      const safe = chess.moves({ verbose: true }).filter((move) => !new Chess(move.after).isGameOver())
      const reply = rivalReply(safe[Math.floor(random() * safe.length)].after, i % 2 ? 'random' : 'defends', random)
      fen = reply.fen
      if (gameAfterReply({ goal: 'mate' }, reply, 'w') !== 'on') return
      expect(new Chess(fen).turn()).toBe('w')
    }
  })

  it('knows when the mate is there', () => {
    expect(mateNow('7k/8/6K1/8/8/8/8/1Q6 w - - 0 1')?.san).toMatch(/#$/)
    expect(mateNow('8/8/8/3k4/8/8/1Q6/4K3 w - - 0 1')).toBeNull()
  })
})
