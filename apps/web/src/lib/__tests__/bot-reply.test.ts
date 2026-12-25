import { describe, expect, it, vi } from 'vitest'
import { ODDS_STARTS } from '@chess-openings/domain'
import { botPromotion, botReply } from '../bot-reply'
import { botLevel } from '../sparring-bot'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// c1=Q leaves the white king without a move; c1=R does not.
const QUEEN_STALEMATES = '8/8/8/8/1k6/8/K1p5/8 b - - 0 1'
const PROMOTES = '8/8/8/8/1k6/8/2p4K/8 b - - 0 1'

function ask(fen: string, key: string, over: Partial<Parameters<typeof botReply>[0]> = {}) {
  const network = vi.fn(async (): Promise<string | null> => null)
  const candidates = vi.fn(async () => [{ move: 'e7e5', score: 0 }])
  return { network, candidates, move: botReply({ fens: [fen], level: botLevel(key), fromLesson: false, random: () => 0.99, network, candidates, ...over }) }
}

describe('botPromotion', () => {
  it('makes a queen, whatever the piece asked for, and leaves the other moves alone', () => {
    expect(botPromotion(PROMOTES, 'c2c1n')).toBe('c2c1q')
    expect(botPromotion(START, 'e2e4')).toBe('e2e4')
  })

  it('takes the next piece when the queen would leave the student without a move', () => {
    expect(botPromotion(QUEEN_STALEMATES, 'c2c1q')).toBe('c2c1r')
  })
})

describe('botReply', () => {
  it('plays the network move of an opening that comes from a lesson, and asks nothing of the engine', async () => {
    const { candidates, move } = ask(START, 'l400', { fromLesson: true, network: async () => 'e2e4' })
    expect(await move).toBe('e2e4')
    expect(candidates).not.toHaveBeenCalled()
  })

  it('leaves the network out of a free game of Bento, light or not', async () => {
    for (const key of ['l300', 'l400']) {
      const { network, move } = ask(START.replace(' w ', ' b '), key)
      expect(await move).toBe('e7e5')
      expect(network).not.toHaveBeenCalled()
    }
  })

  it('falls back to the engine when the network is late', async () => {
    const { network, candidates, move } = ask(START.replace(' w ', ' b '), 'l600')
    expect(await move).toBe('e7e5')
    expect(network).toHaveBeenCalledWith(1)
    expect(candidates).toHaveBeenCalledWith({ depth: 1, multiPv: 8 })
  })

  it('gives up without an answer of the engine', async () => {
    expect(await ask(START, 'l400', { candidates: async () => null }).move).toBeNull()
  })

  it('never promotes to less than a queen at random', async () => {
    // Every legal move in turn, each as a slip of the light Bento.
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const rolls = [0, i / 40]
      const move = await ask(PROMOTES, 'l300', { random: () => rolls.shift() ?? 0 }).move
      if (move) seen.add(move)
    }
    expect([...seen].filter((move) => move.length === 5)).toEqual(['c2c1q'])
  })

  it('plays half of the moves of the first win without a thought', async () => {
    const fen = ODDS_STARTS.firstWin.replace(' w KQ ', ' b KQ ')
    const thought = [{ move: 'e7e5', score: 0 }]
    const reply = (roll: number) => {
      const rolls = [roll, 0]
      return ask(fen, 'l300', { random: () => rolls.shift() ?? 0, candidates: async () => thought }).move
    }
    expect(await reply(0.51)).toBe('e7e5')
    expect(await reply(0.49)).not.toBe('e7e5')
  })
})
