import { reachedMoveLimit } from '../entities/GameLadder'
import { isGameStart } from '../entities/GameStart'
import { judgeSparringGame, type SparringEnding, type SparringVerdict } from '../entities/SparringGame'
import type { GamePly } from '../entities/GameBook'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import { studyDaysBetween } from '../entities/StudyDay'
import type { ISparringGameRepository, StoredSparringGame } from '../repositories/ISparringGameRepository'
import type { IUserRepository } from '../repositories/IUserRepository'
import type { ISparringReplayer } from '../services/ISparringReplayer'

export class InvalidSparringGameError extends Error {
  constructor() {
    super('The game does not follow the rules of chess.')
  }
}

export interface RecordSparringGameInput {
  userId: string
  // Chosen by the browser, so a resend of the same game is recognised.
  gameId: string
  startFen: string
  moves: string[]
  player: 'white' | 'black'
  resigned: boolean
}

export interface SparringPayout {
  verdict: SparringVerdict
  dailyXp: number
  dailyXpDate: Date | null
  dailyGoal: DailyGoalProgress
  levelBefore: LevelProgress
  levelAfter: LevelProgress
}

export type RecordSparringGameResult =
  | { status: 'duplicate'; game: StoredSparringGame }
  | ({ status: 'new'; ending: SparringEnding; studentMoves: number; plies: GamePly[] } & SparringPayout)

// "Today" is the Brasília day (see StudyDay); 36 hours back always covers it.
const LOOKBACK_MS = 36 * 3_600_000

export async function paidOnStudyDay(times: (userId: string, since: Date) => Promise<Date[]>, userId: string, now: Date): Promise<number> {
  const recent = await times(userId, new Date(now.getTime() - LOOKBACK_MS))
  return recent.filter((at) => studyDaysBetween(at, now) === 0).length
}

// A start of the ladder, or a position of a lesson the student can open (see SparringRefusal).
export async function isKnownStart(gameRepo: ISparringGameRepository, userId: string, startFen: string): Promise<boolean> {
  return isGameStart(startFen) || gameRepo.isLessonPosition(userId, startFen)
}

// The XP of a verdict laid on the student's day and level, like a pomodoro's: it fills the
// daily goal but does not touch the streak: only going through the game's review does (see
// ReviewSparringGame).
export async function sparringPayout(userRepo: IUserRepository, userId: string, verdict: SparringVerdict, now: Date): Promise<SparringPayout> {
  const user = await userRepo.findStreak(userId)
  const stored = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
  const before = xpEarnedToday(stored, now)
  const after = verdict.counted ? addDailyXp(stored, verdict.xp, now) : { dailyXp: before, dailyXpDate: stored.dailyXpDate }
  const xp = user?.xp ?? 0
  return {
    verdict,
    dailyXp: after.dailyXp,
    dailyXpDate: after.dailyXpDate,
    dailyGoal: dailyGoalProgress(after.dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), before),
    levelBefore: levelFromXp(xp),
    levelAfter: levelFromXp(xp + verdict.xp),
  }
}

// A game against the engine that the browser says is over. The server replays the moves to
// know how it really ended and how many moves were the student's; the caller persists it.
export class RecordSparringGame {
  constructor(
    private readonly gameRepo: ISparringGameRepository,
    private readonly userRepo: IUserRepository,
    private readonly replayer: ISparringReplayer,
  ) {}

  async execute(input: RecordSparringGameInput, now: Date = new Date()): Promise<RecordSparringGameResult> {
    const { userId, gameId, startFen, moves, player, resigned } = input
    const existing = await this.gameRepo.findGame(userId, gameId)
    if (existing) return { status: 'duplicate', game: existing }

    const replayed = this.replayer.replay(startFen, moves, player)
    if (!replayed) throw new InvalidSparringGameError()
    const { studentMoves } = replayed
    const ending = replayed.ending !== 'ongoing' ? replayed.ending : resigned ? 'resigned' : reachedMoveLimit(startFen, studentMoves) ? 'draw' : 'ongoing'

    const knownStart = await isKnownStart(this.gameRepo, userId, startFen)
    const paidToday = await paidOnStudyDay((u, s) => this.gameRepo.paidGameTimes(u, s), userId, now)
    const verdict = judgeSparringGame({ game: { startFen, moveCount: moves.length, player, ending, studentMoves }, knownStart, paidToday })
    const payout = await sparringPayout(this.userRepo, userId, verdict, now)
    return { status: 'new', ending, studentMoves, plies: replayed.plies, ...payout }
  }
}
