import { GAME_MISTAKE_QUALITY, gameMistakeXp } from '../entities/GameMistake'
import { puzzleResult, type PuzzleResult, type PuzzleRun } from '../entities/PuzzleRating'
import { judgePuzzleAnswer, type PuzzleAnswerVerdict } from '../entities/PuzzleLimits'
import { practiceCard, XP_LOOKBACK_MS, type CardPractice } from '../entities/CardPractice'
import type { IGameMistakeRepository } from '../repositories/IGameMistakeRepository'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export class GameMistakeNotFoundError extends Error {
  constructor(mistakeId: string) {
    super(`Mistake card ${mistakeId} not found.`)
    this.name = 'GameMistakeNotFoundError'
  }
}

export class GameMistakeAnswerRefusedError extends Error {
  constructor(readonly reason: Exclude<PuzzleAnswerVerdict, 'ok'>) {
    super(reason === 'not-served' ? 'This card was not served to the student.' : 'Answer sent too fast after the card was served.')
    this.name = 'GameMistakeAnswerRefusedError'
  }
}

export interface PracticeGameMistakeResult extends CardPractice {
  result: PuzzleResult
}

// One answer to a card made from the student's own mistake. Like SolvePuzzle it only computes:
// the caller stores the attempt, the schedule, the XP and the streak in one transaction. The card
// comes back by SM-2 until the student finds the move; it pays like a puzzle, only when due, and
// under the same daily cap as the puzzles.
export class PracticeGameMistake {
  constructor(
    private readonly mistakeRepo: IGameMistakeRepository,
    private readonly puzzleRepo: IPuzzleRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, mistakeId, run }: { userId: string; mistakeId: string; run: PuzzleRun }, now: Date = new Date()): Promise<PracticeGameMistakeResult> {
    const [card, user, paid] = await Promise.all([
      this.mistakeRepo.findState(userId, mistakeId),
      this.userRepo.findStreak(userId),
      this.puzzleRepo.puzzleXpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS)),
    ])
    if (!card) throw new GameMistakeNotFoundError(mistakeId)
    const verdict = judgePuzzleAnswer(card.servedAt, now)
    if (verdict !== 'ok') throw new GameMistakeAnswerRefusedError(verdict)

    const result = puzzleResult(run)
    return { result, ...practiceCard({ sm2: card.sm2, quality: GAME_MISTAKE_QUALITY[result], xp: (due) => gameMistakeXp(result, due) }, { user, paid }, now) }
  }
}
