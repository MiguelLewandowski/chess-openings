import { describe, it, expect, vi } from 'vitest'
import { RecordSparringGame, InvalidSparringGameError } from '../RecordSparringGame'
import { ReviewSparringGame, SparringGameNotFoundError } from '../ReviewSparringGame'
import type { ISparringGameRepository, StoredSparringGame } from '../../repositories/ISparringGameRepository'
import type { IUserRepository } from '../../repositories/IUserRepository'
import type { ISparringReplayer, ReplayedSparringGame } from '../../services/ISparringReplayer'
import { FIRST_WIN_MOVES } from '../../entities/GameLadder'
import { ODDS_STARTS } from '../../entities/GameStart'
import { SPARRING_DAILY_LIMIT, SPARRING_GAME_XP, SPARRING_REVIEW_XP } from '../../entities/SparringGame'

// 13:00 in Brasília.
const now = new Date('2026-12-15T16:00:00Z')
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function make({ stored = null, paid = [], replayed = { studentMoves: 20, ending: 'checkmate', plies: [] }, inLesson = false }: {
  stored?: StoredSparringGame | null
  paid?: Date[]
  replayed?: ReplayedSparringGame | null
  inLesson?: boolean
} = {}) {
  const gameRepo: ISparringGameRepository = {
    findGame: vi.fn().mockResolvedValue(stored),
    isLessonPosition: vi.fn().mockResolvedValue(inLesson),
    paidGameTimes: vi.fn().mockResolvedValue(paid),
    paidReviewTimes: vi.fn().mockResolvedValue(paid),
  }
  const userRepo: IUserRepository = {
    findStreak: vi.fn().mockResolvedValue({ streak: 1, lastStudyDate: now, bestStreak: 0, frozenDays: [], xp: 98, dailyXp: 4, dailyXpDate: now, dailyGoal: 10 }),
    updateProgress: vi.fn(),
    saveDailyGoal: vi.fn(),
  }
  const replayer: ISparringReplayer = { replay: vi.fn().mockReturnValue(replayed) }
  return { gameRepo, userRepo, replayer }
}

const input = { userId: 'u', gameId: 'g1', startFen: START, moves: ['e2e4'], player: 'white' as const, resigned: false }

describe('RecordSparringGame', () => {
  it('should pay a finished game into the XP of the day and the level, from the replayed moves', async () => {
    const { gameRepo, userRepo, replayer } = make()

    const result = await new RecordSparringGame(gameRepo, userRepo, replayer).execute(input, now)

    expect(result).toMatchObject({ status: 'new', ending: 'checkmate', studentMoves: 20, verdict: { counted: true, xp: SPARRING_GAME_XP } })
    if (result.status !== 'new') throw new Error('expected a new game')
    expect(result.dailyXp).toBe(4 + SPARRING_GAME_XP)
    expect(result.dailyGoal.reached).toBe(false)
    expect(result.levelAfter.level).toBe(2)
    expect(replayer.replay).toHaveBeenCalledWith(START, ['e2e4'], 'white')
  })

  it('should take a resign only when the board has not ended the game itself', async () => {
    const { gameRepo, userRepo, replayer } = make({ replayed: { studentMoves: 12, ending: 'ongoing', plies: [] } })

    const result = await new RecordSparringGame(gameRepo, userRepo, replayer).execute({ ...input, resigned: true }, now)

    expect(result).toMatchObject({ status: 'new', ending: 'resigned', verdict: { counted: true } })
  })

  it('should end the first win as a draw after its last move, and leave the other games open', async () => {
    const open = { replayed: { studentMoves: FIRST_WIN_MOVES, ending: 'ongoing' as const, plies: [] } }
    const { gameRepo, userRepo, replayer } = make(open)
    const first = await new RecordSparringGame(gameRepo, userRepo, replayer).execute({ ...input, startFen: ODDS_STARTS.firstWin }, now)
    expect(first).toMatchObject({ ending: 'draw', verdict: { counted: true } })
    expect(gameRepo.isLessonPosition).not.toHaveBeenCalled()

    const other = make(open)
    const pawns = await new RecordSparringGame(other.gameRepo, other.userRepo, other.replayer).execute({ ...input, startFen: ODDS_STARTS.pawns }, now)
    expect(pawns).toMatchObject({ ending: 'ongoing' })
  })

  it('should pay a game from a position of a lesson, and nothing from a made-up one', async () => {
    const lessonEnd = 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const known = make({ inLesson: true })
    const ok = await new RecordSparringGame(known.gameRepo, known.userRepo, known.replayer).execute({ ...input, startFen: lessonEnd }, now)
    expect(ok).toMatchObject({ verdict: { counted: true } })
    expect(known.gameRepo.isLessonPosition).toHaveBeenCalledWith('u', lessonEnd)

    const madeUp = make({ inLesson: false })
    const refused = await new RecordSparringGame(madeUp.gameRepo, madeUp.userRepo, madeUp.replayer).execute({ ...input, startFen: lessonEnd }, now)
    expect(refused).toMatchObject({ status: 'new', verdict: { counted: false, reason: 'unknown-start' } })
  })

  it('should take the start of the game as known without asking the repository', async () => {
    const { gameRepo, userRepo, replayer } = make({ inLesson: false })
    // The same position with other move counters is still the start.
    await new RecordSparringGame(gameRepo, userRepo, replayer).execute({ ...input, startFen: START.replace(' 0 1', ' 0 3') }, now)
    expect(gameRepo.isLessonPosition).not.toHaveBeenCalled()
  })

  it('should refuse moves that break the rules', async () => {
    const { gameRepo, userRepo, replayer } = make({ replayed: null })

    await expect(new RecordSparringGame(gameRepo, userRepo, replayer).execute(input, now)).rejects.toBeInstanceOf(InvalidSparringGameError)
  })

  it('should answer a resend with the stored game and pay nothing again', async () => {
    const stored: StoredSparringGame = { startFen: START, moveCount: 40, player: 'white', ending: 'checkmate', studentMoves: 20, reviewed: false, xpEarned: 5, reviewXp: 0 }
    const { gameRepo, userRepo, replayer } = make({ stored })

    const result = await new RecordSparringGame(gameRepo, userRepo, replayer).execute(input, now)

    expect(result).toEqual({ status: 'duplicate', game: stored })
    expect(replayer.replay).not.toHaveBeenCalled()
  })

  it('should count only the games paid on the same Brasília day against the limit', async () => {
    // 01:00 UTC on the 15th is still the 14th in Brasília.
    const yesterday = Array.from({ length: SPARRING_DAILY_LIMIT }, () => new Date('2026-12-15T01:00:00Z'))
    const { gameRepo, userRepo, replayer } = make({ paid: yesterday })
    const result = await new RecordSparringGame(gameRepo, userRepo, replayer).execute(input, now)
    expect(result).toMatchObject({ verdict: { counted: true } })

    const today = Array.from({ length: SPARRING_DAILY_LIMIT }, () => new Date('2026-12-15T12:00:00Z'))
    const limited = make({ paid: today })
    const refused = await new RecordSparringGame(limited.gameRepo, limited.userRepo, limited.replayer).execute(input, now)
    expect(refused).toMatchObject({ verdict: { counted: false, reason: 'daily-limit' }, dailyXp: 4 })
  })
})

describe('ReviewSparringGame', () => {
  const stored: StoredSparringGame = { startFen: START, moveCount: 24, player: 'white', ending: 'checkmate', studentMoves: 12, reviewed: false, xpEarned: 5, reviewXp: 0 }

  it('should not pay the review of a game whose start the student never studied', async () => {
    const odd = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1'
    const { gameRepo, userRepo } = make({ stored: { ...stored, startFen: odd }, studied: false })

    const result = await new ReviewSparringGame(gameRepo, userRepo).execute({ userId: 'u', gameId: 'g1' }, now)

    expect(result.verdict).toMatchObject({ counted: false, reason: 'unknown-start' })
    expect(gameRepo.isLessonPosition).toHaveBeenCalledWith('u', odd)
  })

  it('should pay the review of a stored, full game', async () => {
    const { gameRepo, userRepo } = make({ stored })

    const result = await new ReviewSparringGame(gameRepo, userRepo).execute({ userId: 'u', gameId: 'g1' }, now)

    expect(result.verdict).toEqual({ counted: true, xp: SPARRING_REVIEW_XP })
    expect(result.dailyXp).toBe(4 + SPARRING_REVIEW_XP)
  })

  it('should count the review as study of the day, even past the daily XP limit', async () => {
    const yesterday = new Date(now.getTime() - 86_400_000)
    const user = { streak: 4, lastStudyDate: yesterday, bestStreak: 4, frozenDays: [], xp: 98, dailyXp: 0, dailyXpDate: null, dailyGoal: 10 }
    const review = async (stub: Parameters<typeof make>[0]) => {
      const { gameRepo, userRepo } = make(stub)
      vi.mocked(userRepo.findStreak).mockResolvedValue(user)
      return new ReviewSparringGame(gameRepo, userRepo).execute({ userId: 'u', gameId: 'g1' }, now)
    }

    expect((await review({ stored })).streak).toMatchObject({ streak: 5, best: 5 })
    expect((await review({ stored, paid: Array(SPARRING_DAILY_LIMIT).fill(now) })).streak).toMatchObject({ streak: 5 })
    // A quick resign is not a game to study.
    expect((await review({ stored: { ...stored, studentMoves: 2 } })).streak).toBeNull()
  })

  it('should not pay a game reviewed before', async () => {
    const { gameRepo, userRepo } = make({ stored: { ...stored, reviewed: true } })

    const result = await new ReviewSparringGame(gameRepo, userRepo).execute({ userId: 'u', gameId: 'g1' }, now)

    expect(result.verdict).toMatchObject({ counted: false, reason: 'already-reviewed' })
  })

  it('should refuse a game the server never received', async () => {
    const { gameRepo, userRepo } = make()

    await expect(new ReviewSparringGame(gameRepo, userRepo).execute({ userId: 'u', gameId: 'nope' }, now)).rejects.toBeInstanceOf(SparringGameNotFoundError)
  })
})
