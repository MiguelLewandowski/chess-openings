import { describe, expect, it, vi } from 'vitest'
import { AnswerGap, RepertoireMoveRefusedError } from '../AnswerGap'
import { PracticeRepertoireMove, RepertoireAnswerRefusedError, RepertoireMoveNotFoundError } from '../PracticeRepertoireMove'
import type { ChosenMove, IRepertoireRepository, RepertoireMoveState } from '../../repositories/IRepertoireRepository'
import type { IPuzzleRepository } from '../../repositories/IPuzzleRepository'
import type { IUserRepository } from '../../repositories/IUserRepository'
import type { IGamePositions } from '../../services/IGamePositions'

const now = new Date('2026-12-25T15:00:00Z')
const TOMORROW = new Date('2026-12-26T03:00:00Z')

// A fake board: the position after a line is the line itself, and "Zz" is never legal.
const positions: IGamePositions = {
  positionBefore: () => null,
  legalMove: () => null,
  replay: (moves) => (moves.includes('Zz') ? null : { fen: `after:${moves.join(',')}`, moves: [...moves] }),
}

class FakeRepertoire implements IRepertoireRepository {
  readonly cards = new Map<string, ChosenMove & { nextReview: Date }>()

  async findSan(userId: string, { color, key }: { color: string; key: string }) {
    return this.cards.get(`${userId}/${color}/${key}`)?.san ?? null
  }
  async save(userId: string, move: ChosenMove, nextReview: Date | null) {
    const id = `${userId}/${move.color}/${move.key}`
    const card = { ...move, nextReview: nextReview ?? this.cards.get(id)!.nextReview }
    this.cards.set(id, card)
    return { id, nextReview: card.nextReview }
  }
  findState = vi.fn<IRepertoireRepository['findState']>()
}

describe('AnswerGap', () => {
  const choose = (repertoire: FakeRepertoire, move: string, at = now) =>
    new AnswerGap(positions, repertoire).execute({ userId: 'u', color: 'black', line: ['d4'], move, source: 'SUGGESTED' }, at)

  it('should keep the move with the way to its position, asked from tomorrow', async () => {
    const repertoire = new FakeRepertoire()
    expect(await choose(repertoire, 'd5')).toMatchObject({ san: 'd5', nextReview: TOMORROW })
    expect([...repertoire.cards.values()]).toMatchObject([{ key: 'after:d4', next: 'after:d4,d5', line: ['d4'], san: 'd5' }])
  })

  it('should keep one card, with its dates, when the same move is chosen again', async () => {
    const repertoire = new FakeRepertoire()
    await choose(repertoire, 'd5')
    const again = await choose(repertoire, 'd5', new Date('2027-01-10T15:00:00Z'))
    expect(repertoire.cards.size).toBe(1)
    expect(again.nextReview).toEqual(TOMORROW)
  })

  it('should start over when another move takes its place', async () => {
    const repertoire = new FakeRepertoire()
    await choose(repertoire, 'd5')
    const other = await choose(repertoire, 'Nf6', new Date('2027-01-10T15:00:00Z'))
    expect([...repertoire.cards.values()].map((c) => c.san)).toEqual(['Nf6'])
    expect(other.nextReview).toEqual(new Date('2027-01-11T03:00:00Z'))
  })

  it('should refuse a line that is not a game, or where the other side is to move', async () => {
    const answer = new AnswerGap(positions, new FakeRepertoire())
    const base = { userId: 'u', source: 'OWN' as const }
    await expect(answer.execute({ ...base, color: 'black', line: ['Zz'], move: 'd5' }, now)).rejects.toBeInstanceOf(RepertoireMoveRefusedError)
    await expect(answer.execute({ ...base, color: 'black', line: ['d4'], move: 'Zz' }, now)).rejects.toBeInstanceOf(RepertoireMoveRefusedError)
    await expect(answer.execute({ ...base, color: 'white', line: ['d4'], move: 'd5' }, now)).rejects.toBeInstanceOf(RepertoireMoveRefusedError)
  })
})

describe('PracticeRepertoireMove', () => {
  const run = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }
  const due: RepertoireMoveState = {
    id: 'm',
    sm2: { easinessFactor: 2.5, interval: 0, repetitions: 0, nextReview: new Date(now.getTime() - 1000) },
    servedAt: new Date(now.getTime() - 10_000),
  }
  const practice = (state: RepertoireMoveState | null, over = {}) => {
    const repertoire = new FakeRepertoire()
    repertoire.findState.mockResolvedValue(state)
    const puzzles = { puzzleXpSince: vi.fn().mockResolvedValue([]) } as unknown as IPuzzleRepository
    const users = { findStreak: vi.fn().mockResolvedValue(null) } as unknown as IUserRepository
    return new PracticeRepertoireMove(repertoire, puzzles, users).execute({ userId: 'u', moveId: 'm', run: { ...run, ...over } }, now)
  }

  it('should space out what was remembered and bring back tomorrow what was not', async () => {
    expect(await practice(due)).toMatchObject({ result: 'solved', sm2: { interval: 1, repetitions: 1, nextReview: TOMORROW }, streak: { streak: 1 } })
    expect(await practice(due, { mistakes: 1 })).toMatchObject({ result: 'failed', xpEarned: 0, sm2: { repetitions: 0, nextReview: TOMORROW } })
  })

  it('should pay only what was due', async () => {
    expect((await practice(due)).xpEarned).toBeGreaterThan(0)
    expect((await practice({ ...due, sm2: { ...due.sm2, nextReview: TOMORROW } })).xpEarned).toBe(0)
  })

  it('should refuse what was not served, came too fast or is not theirs', async () => {
    await expect(practice({ ...due, servedAt: null })).rejects.toBeInstanceOf(RepertoireAnswerRefusedError)
    await expect(practice({ ...due, servedAt: new Date(now.getTime() - 500) })).rejects.toBeInstanceOf(RepertoireAnswerRefusedError)
    await expect(practice(null)).rejects.toBeInstanceOf(RepertoireMoveNotFoundError)
  })
})
