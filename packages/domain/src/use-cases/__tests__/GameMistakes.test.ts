import { describe, it, expect, vi } from 'vitest'
import { LoadMistakeGames, SaveGameMistakes, type GameSources } from '../SaveGameMistakes'
import { GameMistakeAnswerRefusedError, GameMistakeNotFoundError, PracticeGameMistake } from '../PracticeGameMistake'
import type { IGameHistorySource, PlayedGame } from '../../services/IGameHistorySource'
import type { IGamePositions } from '../../services/IGamePositions'
import type { IGameMistakeRepository, GameMistakeState, NewGameMistake } from '../../repositories/IGameMistakeRepository'
import type { AnswerReview, IRepertoireReviewRepository } from '../../repositories/IRepertoireReviewRepository'
import type { IPuzzleRepository } from '../../repositories/IPuzzleRepository'
import type { IUserRepository } from '../../repositories/IUserRepository'
import type { PuzzleXpEntry } from '../../entities/PuzzleLimits'
import { PUZZLE_DAILY_XP_CAP } from '../../entities/PuzzleLimits'
import { PUZZLE_SOLVED_XP } from '../../entities/PuzzleRating'
import { reviewDueFrom } from '../../entities/UserProgress'
import { MISTAKES_PER_GAME } from '../../entities/GameMistake'

const now = new Date('2026-12-16T15:00:00Z')

function game(overrides: Partial<PlayedGame> = {}): PlayedGame {
  return {
    id: 'g1',
    url: 'https://lichess.org/g1',
    playedAt: '2026-12-15T10:00:00Z',
    speed: 'blitz',
    playerColor: 'white',
    playerRating: 900,
    opponentRating: 920,
    result: 'loss',
    opening: { family: 'Italian Game', name: 'Italian Game', eco: 'C50' },
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5'],
    evalCpAfterOpening: null,
    plyEvals: null,
    ...overrides,
  }
}

function sourcesWith(games: PlayedGame[]): { sources: GameSources; source: IGameHistorySource } {
  const source: IGameHistorySource = { recentGames: vi.fn().mockResolvedValue({ games, complete: true }) }
  const unused: IGameHistorySource = { recentGames: vi.fn() }
  return { sources: { lichess: source, chesscom: unused }, source }
}

// A fake board: ply n is "fen-n" with the played move "p<n>"; legal moves start with "x".
const positions: IGamePositions = {
  positionBefore: (moves, ply) => (ply < moves.length ? { fen: `fen-${ply}`, uci: `p${ply}`, san: moves[ply] } : null),
  replay: () => null,
  legalMove: (_fen, uci) => (uci.startsWith('x') || uci.startsWith('p') ? { uci, san: `S${uci}` } : null),
}

function repo(saved = 1): IGameMistakeRepository & { stored: NewGameMistake[] } {
  const stored: NewGameMistake[] = []
  return {
    stored,
    saveNew: vi.fn(async (_u: string, m: NewGameMistake[]) => {
      stored.push(...m)
      return Math.min(saved, m.length)
    }),
    findState: vi.fn(),
  }
}

function reviewsOf(reviews: (AnswerReview | null)[]): IRepertoireReviewRepository {
  return { findReviews: vi.fn().mockResolvedValue(reviews), bringForward: vi.fn() }
}
// Nothing in the repertoire.
const unanswered: IRepertoireReviewRepository = { findReviews: async (_u, asked) => asked.map(() => null), bringForward: vi.fn() }

describe('LoadMistakeGames', () => {
  it('should pass on that the student gave up, so a queued request is never sent', async () => {
    const { sources, source } = sourcesWith([game()])
    const gaveUp = () => true
    await new LoadMistakeGames(sources).execute('lichess', 'someone', gaveUp)
    expect(source.recentGames).toHaveBeenCalledWith(expect.objectContaining({ gaveUp }))
  })

  it('should ask the platform for whole recent games and hand them over without storing', async () => {
    const { sources, source } = sourcesWith([game({ plyEvals: [{ cp: 20, mate: null, best: null }] })])
    const loaded = await new LoadMistakeGames(sources).execute('lichess', 'someone')
    expect(source.recentGames).toHaveBeenCalledWith(expect.objectContaining({ username: 'someone', wholeGames: true }))
    expect(loaded.games[0]).toMatchObject({ id: 'g1', playerColor: 'white', evals: [{ cp: 20, mate: null, best: null }] })
    expect(loaded.partial).toBe(false)
  })
})

describe('SaveGameMistakes', () => {
  const found = (over: object = {}) => ({ gameId: 'g1', ply: 6, bestMove: 'x1', kind: 'hung-piece' as const, piece: 'q' as const, ...over })

  it('should store the position replayed by the server, never one sent by the browser', async () => {
    const { sources } = sourcesWith([game()])
    const r = repo()
    const result = await new SaveGameMistakes(sources, positions, r, unanswered).execute({ userId: 'u', platform: 'lichess', username: 'someone', found: [found()] })
    expect(result).toEqual({ saved: 1, inRepertoire: 0, rejected: 0, refused: { gameGone: 0, notConfirmed: 0, overLimit: 0 } })
    expect(r.stored[0]).toMatchObject({ fen: 'fen-6', playedMove: 'p6', playedSan: 'Nxe5', bestMove: 'x1', gameUrl: 'https://lichess.org/g1', kind: 'hung-piece' })
  })

  it('should refuse a game that is not one of the player\'s recent ones', async () => {
    const { sources } = sourcesWith([game()])
    const r = repo()
    const result = await new SaveGameMistakes(sources, positions, r, unanswered).execute({ userId: 'u', platform: 'lichess', username: 'x', found: [found({ gameId: 'other' })] })
    // The student is told why: the game is no longer among the last ones.
    expect(result).toEqual({ saved: 0, inRepertoire: 0, rejected: 1, refused: { gameGone: 1, notConfirmed: 0, overLimit: 0 } })
    expect(r.saveNew).not.toHaveBeenCalled()
  })

  it('should refuse the opponent\'s move, a ply past the end, an illegal move and the move played', async () => {
    const { sources } = sourcesWith([game()])
    const r = repo()
    const result = await new SaveGameMistakes(sources, positions, r, unanswered).execute({
      userId: 'u',
      platform: 'lichess',
      username: 'x',
      found: [found({ ply: 5 }), found({ ply: 40 }), found({ bestMove: 'zz' }), found({ bestMove: 'p6' }), found({ kind: 'blunder' }), found({ ply: -2 })],
    })
    expect(result).toEqual({ saved: 0, inRepertoire: 0, rejected: 6, refused: { gameGone: 0, notConfirmed: 6, overLimit: 0 } })
  })

  it('should take Black\'s moves for a player with Black, and keep a few per game', async () => {
    const { sources } = sourcesWith([game({ playerColor: 'black' })])
    const r = repo(10)
    const plies = [1, 3, 5, 7]
    const result = await new SaveGameMistakes(sources, positions, r, unanswered).execute({ userId: 'u', platform: 'lichess', username: 'x', found: plies.map((ply) => found({ ply })) })
    expect(r.stored).toHaveLength(MISTAKES_PER_GAME)
    expect(result.rejected).toBe(plies.length - MISTAKES_PER_GAME)
    expect(result.refused.overLimit).toBe(plies.length - MISTAKES_PER_GAME)
  })

  describe('in a position of the repertoire', () => {
    const far = new Date('2027-02-01T03:00:00Z')
    const review = (over: Partial<AnswerReview> = {}): AnswerReview => ({ card: { kind: 'own', moveId: 'm1' }, san: 'O-O', nextReview: far, seenAt: new Date('2026-12-01T12:00:00Z'), ...over })
    async function save(reviews: (AnswerReview | null)[], games = [game()], ...mistakes: object[]) {
      const r = repo(10)
      const repertoire = reviewsOf(reviews)
      const input = { userId: 'u', platform: 'lichess' as const, username: 'x', found: mistakes.length ? mistakes.map(found) : [found()] }
      const result = await new SaveGameMistakes(sourcesWith(games).sources, positions, r, repertoire).execute(input, now)
      return { result, cards: r.stored, brought: vi.mocked(repertoire.bringForward).mock.calls }
    }

    it('should bring the review of the answer to tomorrow, with no new card', async () => {
      const { result, cards, brought } = await save([review()])
      expect(result).toEqual({ saved: 0, inRepertoire: 1, rejected: 0, refused: { gameGone: 0, notConfirmed: 0, overLimit: 0 } })
      expect(cards).toEqual([])
      expect(brought).toEqual([['u', { kind: 'own', moveId: 'm1' }, reviewDueFrom(now, 1), now]])
    })

    it('should leave the review alone when it is due by then, or was done after that game', async () => {
      expect((await save([review({ nextReview: now })])).brought).toEqual([])
      const seen = await save([review({ seenAt: now })])
      expect(seen.brought).toEqual([])
      expect(seen.result).toMatchObject({ saved: 0, inRepertoire: 1 })
    })

    it('should still make a card when the move of the repertoire is the one that went wrong', async () => {
      const { result, brought } = await save([review({ san: 'Nxe5' })])
      expect(result).toMatchObject({ saved: 1, inRepertoire: 0 })
      expect(brought).toEqual([])
    })

    it('should bring back a few at most, and each only once', async () => {
      const games = ['a', 'b', 'c', 'd', 'e'].map((id) => game({ id }))
      const moves = ['m1', 'm1', 'm2', 'm3', 'm4'].map((moveId) => review({ card: { kind: 'own', moveId } }))
      const { result, brought } = await save(moves, games, ...games.map(({ id }) => ({ gameId: id })))
      expect(brought.map(([, card]) => card)).toEqual(['m1', 'm2', 'm3'].map((moveId) => ({ kind: 'own', moveId })))
      expect(result).toMatchObject({ saved: 0, inRepertoire: 5 })
    })
  })
})

describe('PracticeGameMistake', () => {
  function make({ state, xpToday = [] }: { state?: Partial<GameMistakeState> | null; xpToday?: PuzzleXpEntry[] } = {}) {
    const card: GameMistakeState | null =
      state === null
        ? null
        : {
            id: 'm1',
            sm2: { easinessFactor: 2.5, interval: 0, repetitions: 0, nextReview: new Date(now.getTime() - 60_000) },
            servedAt: new Date(now.getTime() - 10_000),
            ...state,
          }
    const mistakeRepo: IGameMistakeRepository = { saveNew: vi.fn(), findState: vi.fn().mockResolvedValue(card) }
    const puzzleRepo = { puzzleXpSince: vi.fn().mockResolvedValue(xpToday) } as unknown as IPuzzleRepository
    const userRepo: IUserRepository = {
      findStreak: vi.fn().mockResolvedValue({ streak: 2, lastStudyDate: null, bestStreak: 0, frozenDays: [], xp: 100, dailyXp: 0, dailyXpDate: null, dailyGoal: 20 }),
      updateProgress: vi.fn(),
      saveDailyGoal: vi.fn(),
    }
    return new PracticeGameMistake(mistakeRepo, puzzleRepo, userRepo)
  }
  const clean = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

  it('should pay a due card found clean and space it out', async () => {
    const r = await make().execute({ userId: 'u', mistakeId: 'm1', run: clean }, now)
    expect(r.result).toBe('solved')
    expect(r.xpEarned).toBe(PUZZLE_SOLVED_XP)
    expect(r.sm2.interval).toBe(1)
    expect(r.sm2.repetitions).toBe(1)
  })

  it('should bring a missed card back tomorrow and pay nothing', async () => {
    const r = await make().execute({ userId: 'u', mistakeId: 'm1', run: { ...clean, mistakes: 1 } }, now)
    expect(r.result).toBe('failed')
    expect(r.xpEarned).toBe(0)
    expect(r.sm2.repetitions).toBe(0)
    expect(r.sm2.interval).toBe(1)
  })

  it('should not pay a card practised before its review', async () => {
    const r = await make({ state: { sm2: { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: new Date('2026-12-20T12:00:00Z') } } }).execute(
      { userId: 'u', mistakeId: 'm1', run: clean },
      now,
    )
    expect(r.early).toBe(true)
    expect(r.xpEarned).toBe(0)
    expect(r.sm2.interval).toBe(6)
  })

  it('should share the puzzles\' daily cap', async () => {
    const r = await make({ xpToday: [{ at: now, xp: PUZZLE_DAILY_XP_CAP - 1, rush: false }] }).execute({ userId: 'u', mistakeId: 'm1', run: clean }, now)
    expect(r.xpEarned).toBe(1)
    expect(r.dailyCapReached).toBe(true)
  })

  it('should refuse a card not served, answered too fast, or unknown', async () => {
    await expect(make({ state: { servedAt: null } }).execute({ userId: 'u', mistakeId: 'm1', run: clean }, now)).rejects.toBeInstanceOf(GameMistakeAnswerRefusedError)
    await expect(make({ state: { servedAt: new Date(now.getTime() - 500) } }).execute({ userId: 'u', mistakeId: 'm1', run: clean }, now)).rejects.toBeInstanceOf(GameMistakeAnswerRefusedError)
    await expect(make({ state: null }).execute({ userId: 'u', mistakeId: 'm1', run: clean }, now)).rejects.toBeInstanceOf(GameMistakeNotFoundError)
  })
})
