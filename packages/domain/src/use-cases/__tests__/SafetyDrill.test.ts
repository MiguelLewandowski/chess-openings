import { describe, it, expect, vi } from 'vitest'
import { BuildSafetyDrill } from '../BuildSafetyDrill'
import { AnswerSafetyDrill, SafetyAnswerRefusedError, SafetyCardNotFoundError } from '../AnswerSafetyDrill'
import type { BoardMove, IBoardSafety, SquareExchange } from '../../services/IBoardSafety'
import type { ISafetyDrillRepository, SafetyCardState } from '../../repositories/ISafetyDrillRepository'
import type { IPuzzleRepository } from '../../repositories/IPuzzleRepository'
import type { IUserRepository } from '../../repositories/IUserRepository'
import type { PuzzleXpEntry } from '../../entities/PuzzleLimits'
import { PUZZLE_DAILY_XP_CAP } from '../../entities/PuzzleLimits'
import { PUZZLE_SOLVED_XP } from '../../entities/PuzzleRating'
import type { SafetyColor } from '../../entities/SafetyDrill'

const now = new Date('2026-12-16T15:00:00Z')

// A fake board: "before" (Black, the opponent, to move), "after" once Black plays m0, "solved"
// after White's m1. The exchanges are given per position and color.
const hangingKnight: SquareExchange = { target: { square: 'e5', piece: 'n' }, captures: [{ square: 'f3', piece: 'n' }], attackers: 1, defenders: 0 }
const guardedBishop: SquareExchange = { target: { square: 'c5', piece: 'b' }, captures: [{ square: 'd4', piece: 'p' }, { square: 'b6', piece: 'p' }], attackers: 1, defenders: 1 }
const safeRook: SquareExchange = { target: { square: 'a1', piece: 'r' }, captures: [], attackers: 0, defenders: 1 }
const loosePawn: SquareExchange = { target: { square: 'e4', piece: 'p' }, captures: [{ square: 'd5', piece: 'p' }], attackers: 1, defenders: 0 }

interface BoardSetup {
  check?: string[]
  enPassant?: string[]
  exchanges?: Record<string, SquareExchange[] | null>
  solutionTo?: string
}

function board({ check = [], enPassant = [], exchanges = {}, solutionTo = 'e5' }: BoardSetup = {}): IBoardSafety {
  const move = (fen: string, to: string): BoardMove => ({ fen, uci: `a1${to}`, san: `X${to}`, from: 'a1', to })
  return {
    sideToMove: (fen) => (fen === 'before' ? 'b' : fen === 'after' ? 'w' : null),
    inCheck: (fen) => check.includes(fen),
    enPassant: (fen) => enPassant.includes(fen),
    exchanges: (fen: string, color: SafetyColor) => { const key = `${fen}:${color}`; return key in exchanges ? exchanges[key] : [] },
    play: (fen, uci) => (fen === 'before' && uci === 'm0' ? move('after', 'g4') : fen === 'after' && uci === 'm1' ? move('solved', solutionTo) : null),
  }
}

const source = { fen: 'before', moves: ['m0', 'm1'] }

describe('BuildSafetyDrill', () => {
  it('should ask for the opponent pieces the student can win, after the opponent move', () => {
    const r = new BuildSafetyDrill(board({ exchanges: { 'after:b': [hangingKnight, guardedBishop] } })).execute('win', source)
    if (!('drill' in r)) throw new Error(r.rejected)
    expect(r.drill.fen).toBe('after')
    expect(r.drill.studentColor).toBe('w')
    expect(r.drill.answer).toEqual(['c5', 'e5'])
    expect(r.drill.pieces.find((p) => p.square === 'c5')).toMatchObject({ inDanger: true, gain: 2, attackers: 1, defenders: 1, defender: { square: 'b6', piece: 'p' } })
  })

  it('should drop a win position whose puzzle solution takes something else', () => {
    const r = new BuildSafetyDrill(board({ exchanges: { 'after:b': [hangingKnight] }, solutionTo: 'h7' })).execute('win', source)
    expect(r).toEqual({ rejected: 'unclear' })
  })

  it('should ask for the student pieces in danger before the opponent moves', () => {
    const r = new BuildSafetyDrill(board({ exchanges: { 'before:w': [loosePawn, safeRook] } })).execute('protect', source)
    if (!('drill' in r)) throw new Error(r.rejected)
    expect(r.drill.fen).toBe('before')
    expect(r.drill.lastMove).toBeNull()
    expect(r.drill.answer).toEqual(['e4'])
  })

  it('should ask what the opponent move threatens, with the move shown', () => {
    const r = new BuildSafetyDrill(board({ exchanges: { 'before:w': [safeRook], 'after:w': [loosePawn, safeRook] } })).execute('threat', source)
    if (!('drill' in r)) throw new Error(r.rejected)
    expect(r.drill.lastMove?.uci).toBe('a1g4')
    expect(r.drill.answer).toEqual(['e4'])
  })

  it('should drop a threat position where something was already in danger before the move', () => {
    const r = new BuildSafetyDrill(board({ exchanges: { 'before:w': [loosePawn], 'after:w': [loosePawn] } })).execute('threat', source)
    expect(r).toEqual({ rejected: 'unclear' })
  })

  it('should drop positions with a king in check, a promotion, nothing or too much in danger', () => {
    expect(new BuildSafetyDrill(board({ check: ['after'] })).execute('win', source)).toEqual({ rejected: 'check' })
    expect(new BuildSafetyDrill(board({ exchanges: { 'after:w': null } })).execute('threat', source)).toEqual({ rejected: 'check' })
    expect(new BuildSafetyDrill(board({ exchanges: { 'before:w': [{ ...loosePawn, promotes: true }] } })).execute('protect', source)).toEqual({ rejected: 'promotion' })
    expect(new BuildSafetyDrill(board({ exchanges: { 'before:w': [safeRook] } })).execute('protect', source)).toEqual({ rejected: 'empty' })
    const many = ['a2', 'b2', 'c2', 'd2'].map((square) => ({ ...loosePawn, target: { square, piece: 'p' as const } }))
    expect(new BuildSafetyDrill(board({ exchanges: { 'before:w': many } })).execute('protect', source)).toEqual({ rejected: 'crowded' })
  })

  it('should drop a position where an en passant capture is possible', () => {
    expect(new BuildSafetyDrill(board({ enPassant: ['before'], exchanges: { 'before:w': [loosePawn] } })).execute('protect', source)).toEqual({ rejected: 'unclear' })
    expect(new BuildSafetyDrill(board({ enPassant: ['after'], exchanges: { 'after:b': [hangingKnight] } })).execute('win', source)).toEqual({ rejected: 'unclear' })
  })

  it('should look at the danger before the move first, and stop there when there was some', () => {
    const fake = board({ exchanges: { 'before:w': [loosePawn], 'after:w': [loosePawn] } })
    const spy = vi.spyOn(fake, 'exchanges')
    expect(new BuildSafetyDrill(fake).execute('threat', source)).toEqual({ rejected: 'unclear' })
    expect(spy.mock.calls.map((c) => c[0])).toEqual(['before'])
  })

  it('should count the pieces that can really take back, x-ray included, and keep an attacker that cannot take', () => {
    const xray: SquareExchange = {
      target: { square: 'e3', piece: 'n' },
      captures: [{ square: 'e7', piece: 'r' }, { square: 'e2', piece: 'r' }, { square: 'e8', piece: 'r' }, { square: 'e1', piece: 'r' }],
      attackers: 2,
      defenders: 1,
    }
    const pinned: SquareExchange = { target: { square: 'a1', piece: 'r' }, captures: [], attackers: 1, defenders: 0, blocker: { square: 'b2', piece: 'b' } }
    const r = new BuildSafetyDrill(board({ exchanges: { 'before:w': [loosePawn, xray, pinned] } })).execute('protect', source)
    if (!('drill' in r)) throw new Error(r.rejected)
    expect(r.drill.pieces.find((p) => p.square === 'e3')).toMatchObject({ retakers: 2 })
    expect(r.drill.pieces.find((p) => p.square === 'a1')).toMatchObject({ inDanger: false, attacker: null, blocker: { square: 'b2', piece: 'b' } })
  })

  it('should drop a puzzle that does not replay', () => {
    expect(new BuildSafetyDrill(board()).execute('win', { fen: 'nonsense', moves: ['m0', 'm1'] })).toEqual({ rejected: 'illegal' })
    expect(new BuildSafetyDrill(board()).execute('win', { fen: 'before', moves: ['zz', 'm1'] })).toEqual({ rejected: 'illegal' })
  })
})

describe('AnswerSafetyDrill', () => {
  function make({ state, xpToday = [] }: { state?: Partial<SafetyCardState> | null; xpToday?: PuzzleXpEntry[] } = {}) {
    const card: SafetyCardState | null =
      state === null
        ? null
        : {
            id: 'c1',
            kind: 'protect',
            source,
            sm2: { easinessFactor: 2.5, interval: 0, repetitions: 0, nextReview: new Date(now.getTime() - 60_000) },
            servedAt: new Date(now.getTime() - 10_000),
            ...state,
          }
    const cards: ISafetyDrillRepository = { findState: vi.fn().mockResolvedValue(card) }
    const puzzleRepo = { puzzleXpSince: vi.fn().mockResolvedValue(xpToday) } as unknown as IPuzzleRepository
    const userRepo: IUserRepository = {
      findStreak: vi.fn().mockResolvedValue({ streak: 2, lastStudyDate: null, bestStreak: 0, frozenDays: [], xp: 100, dailyXp: 0, dailyXpDate: null, dailyGoal: 20 }),
      updateProgress: vi.fn(),
      saveDailyGoal: vi.fn(),
    }
    return new AnswerSafetyDrill(cards, puzzleRepo, userRepo, board({ exchanges: { 'before:w': [loosePawn, safeRook] } }))
  }

  it('should grade on the server, pay a clean answer and space the card out', async () => {
    const r = await make().execute({ userId: 'u', cardId: 'c1', squares: ['e4'] }, now)
    expect(r.result).toBe('solved')
    expect(r.xpEarned).toBe(PUZZLE_SOLVED_XP)
    expect(r.sm2.interval).toBe(1)
    expect(r.drill.answer).toEqual(['e4'])
  })

  it('should fail a wrong answer, say what was missed and bring the card back tomorrow', async () => {
    const r = await make().execute({ userId: 'u', cardId: 'c1', squares: ['a1'] }, now)
    expect(r.result).toBe('failed')
    expect(r.missed).toEqual(['e4'])
    expect(r.extra).toEqual(['a1'])
    expect(r.xpEarned).toBe(0)
    expect(r.sm2.repetitions).toBe(0)
  })

  it('should share the puzzles daily cap', async () => {
    const r = await make({ xpToday: [{ at: now, xp: PUZZLE_DAILY_XP_CAP - 1, rush: false }] }).execute({ userId: 'u', cardId: 'c1', squares: ['e4'] }, now)
    expect(r.xpEarned).toBe(1)
    expect(r.dailyCapReached).toBe(true)
  })

  it('should not pay a card answered before its review', async () => {
    const r = await make({ state: { sm2: { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: new Date('2026-12-20T12:00:00Z') } } }).execute(
      { userId: 'u', cardId: 'c1', squares: ['e4'] },
      now,
    )
    expect(r.early).toBe(true)
    expect(r.xpEarned).toBe(0)
  })

  it('should refuse a card not served, answered too fast, or unknown', async () => {
    const answer = { userId: 'u', cardId: 'c1', squares: ['e4'] }
    await expect(make({ state: { servedAt: null } }).execute(answer, now)).rejects.toBeInstanceOf(SafetyAnswerRefusedError)
    await expect(make({ state: { servedAt: new Date(now.getTime() - 500) } }).execute(answer, now)).rejects.toBeInstanceOf(SafetyAnswerRefusedError)
    await expect(make({ state: null }).execute(answer, now)).rejects.toBeInstanceOf(SafetyCardNotFoundError)
  })
})
