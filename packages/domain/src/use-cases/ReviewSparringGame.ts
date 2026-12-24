import { judgeSparringReview, type SparringVerdict } from '../entities/SparringGame'
import { advanceStreak, streakStateOf, type StreakAdvance } from '../entities/Streak'
import type { ISparringGameRepository } from '../repositories/ISparringGameRepository'
import type { IUserRepository } from '../repositories/IUserRepository'
import { isKnownStart, paidOnStudyDay, sparringPayout, type SparringPayout } from './RecordSparringGame'

export class SparringGameNotFoundError extends Error {
  constructor() {
    super('Game not found.')
  }
}

export interface SparringReviewPayout extends SparringPayout {
  // Null when the review does not count as a study day.
  streak: StreakAdvance | null
}

// Past the daily limit a review pays no XP, but it is still study.
const isStudy = (verdict: SparringVerdict): boolean => verdict.counted || verdict.reason === 'daily-limit'

// The student went through the review of a full game: its key moments, with the better
// move of each. Paid once per game, and it makes the day a study day; the caller marks the game
// reviewed.
export class ReviewSparringGame {
  constructor(
    private readonly gameRepo: ISparringGameRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, gameId }: { userId: string; gameId: string }, now: Date = new Date()): Promise<SparringReviewPayout> {
    const game = await this.gameRepo.findGame(userId, gameId)
    if (!game) throw new SparringGameNotFoundError()
    const paidToday = await paidOnStudyDay((u, s) => this.gameRepo.paidReviewTimes(u, s), userId, now)
    const knownStart = await isKnownStart(this.gameRepo, userId, game.startFen)
    const verdict = judgeSparringReview({ game, knownStart, paidToday })
    const [payout, user] = await Promise.all([sparringPayout(this.userRepo, userId, verdict, now), this.userRepo.findStreak(userId)])
    return { ...payout, streak: isStudy(verdict) ? advanceStreak(streakStateOf(user), now) : null }
  }
}
