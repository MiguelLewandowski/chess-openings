import { practiceCard, XP_LOOKBACK_MS, type CardPractice } from '../entities/CardPractice'
import { GAME_MISTAKE_QUALITY, gameMistakeXp } from '../entities/GameMistake'
import { judgePuzzleAnswer, type PuzzleAnswerVerdict } from '../entities/PuzzleLimits'
import { puzzleResult, type PuzzleResult, type PuzzleRun } from '../entities/PuzzleRating'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IRepertoireRepository } from '../repositories/IRepertoireRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export class RepertoireMoveNotFoundError extends Error {
  constructor(moveId: string) {
    super(`Repertoire move ${moveId} not found.`)
    this.name = 'RepertoireMoveNotFoundError'
  }
}

export class RepertoireAnswerRefusedError extends Error {
  constructor(readonly reason: Exclude<PuzzleAnswerVerdict, 'ok'>) {
    super(reason === 'not-served' ? 'This move was not served to the student.' : 'Answer sent too fast after the move was served.')
    this.name = 'RepertoireAnswerRefusedError'
  }
}

export interface PracticeRepertoireMoveResult extends CardPractice {
  result: PuzzleResult
}

// One practice of a move the student chose. It is scored and paid like a card from their own games,
// a single move to find, and only computes: the caller stores everything in one transaction.
export class PracticeRepertoireMove {
  constructor(
    private readonly repertoire: IRepertoireRepository,
    private readonly puzzleRepo: IPuzzleRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, moveId, run }: { userId: string; moveId: string; run: PuzzleRun }, now: Date = new Date()): Promise<PracticeRepertoireMoveResult> {
    const [card, user, paid] = await Promise.all([
      this.repertoire.findState(userId, moveId),
      this.userRepo.findStreak(userId),
      this.puzzleRepo.puzzleXpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS)),
    ])
    if (!card) throw new RepertoireMoveNotFoundError(moveId)
    const verdict = judgePuzzleAnswer(card.servedAt, now)
    if (verdict !== 'ok') throw new RepertoireAnswerRefusedError(verdict)

    const result = puzzleResult(run)
    return { result, ...practiceCard({ sm2: card.sm2, quality: GAME_MISTAKE_QUALITY[result], xp: (due) => gameMistakeXp(result, due) }, { user, paid }, now) }
  }
}
