import { judgeSparringReview } from '../entities/SparringGame'
import type { ISparringGameRepository } from '../repositories/ISparringGameRepository'
import type { IUserRepository } from '../repositories/IUserRepository'
import { isKnownStart, paidOnStudyDay, sparringPayout, type SparringPayout } from './RecordSparringGame'

export class SparringGameNotFoundError extends Error {
  constructor() {
    super('Game not found.')
  }
}

// The student went through the review of a full game: its key moments, with the better
// move of each. Paid once per game; the caller marks the game reviewed.
export class ReviewSparringGame {
  constructor(
    private readonly gameRepo: ISparringGameRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, gameId }: { userId: string; gameId: string }, now: Date = new Date()): Promise<SparringPayout> {
    const game = await this.gameRepo.findGame(userId, gameId)
    if (!game) throw new SparringGameNotFoundError()
    const paidToday = await paidOnStudyDay((u, s) => this.gameRepo.paidReviewTimes(u, s), userId, now)
    const knownStart = await isKnownStart(this.gameRepo, userId, game.startFen)
    const verdict = judgeSparringReview({ game, knownStart, paidToday })
    return sparringPayout(this.userRepo, userId, verdict, now)
  }
}
