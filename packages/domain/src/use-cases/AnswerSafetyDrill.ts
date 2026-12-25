import { gradeSafetyAnswer, safetyDrillXp, SAFETY_QUALITY, type SafetyGrade } from '../entities/SafetyDrill'
import { judgePuzzleAnswer, type PuzzleAnswerVerdict } from '../entities/PuzzleLimits'
import { practiceCard, XP_LOOKBACK_MS, type CardPractice } from '../entities/CardPractice'
import type { ISafetyDrillRepository } from '../repositories/ISafetyDrillRepository'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IUserRepository } from '../repositories/IUserRepository'
import type { IBoardSafety } from '../services/IBoardSafety'
import { BuildSafetyDrill, type SafetyDrill } from './BuildSafetyDrill'

export class SafetyCardNotFoundError extends Error {
  constructor(cardId: string) {
    super(`Safety card ${cardId} not found.`)
    this.name = 'SafetyCardNotFoundError'
  }
}

export class SafetyAnswerRefusedError extends Error {
  constructor(readonly reason: Exclude<PuzzleAnswerVerdict, 'ok'>) {
    super(reason === 'not-served' ? 'This card was not served to the student.' : 'Answer sent too fast after the card was served.')
    this.name = 'SafetyAnswerRefusedError'
  }
}

export interface AnswerSafetyDrillResult extends SafetyGrade, CardPractice {
  drill: SafetyDrill
}

// One answer to a safety card. The server grades it: the answer is computed again from the
// position (the browser never had it). Like the other cards it only computes; the caller stores
// the attempt, the schedule, the XP and the streak in one transaction.
export class AnswerSafetyDrill {
  constructor(
    private readonly cards: ISafetyDrillRepository,
    private readonly puzzleRepo: IPuzzleRepository,
    private readonly userRepo: IUserRepository,
    private readonly board: IBoardSafety,
  ) {}

  async execute({ userId, cardId, squares }: { userId: string; cardId: string; squares: readonly string[] }, now: Date = new Date()): Promise<AnswerSafetyDrillResult> {
    const [card, user, paid] = await Promise.all([
      this.cards.findState(userId, cardId),
      this.userRepo.findStreak(userId),
      this.puzzleRepo.puzzleXpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS)),
    ])
    if (!card) throw new SafetyCardNotFoundError(cardId)
    const verdict = judgePuzzleAnswer(card.servedAt, now)
    if (verdict !== 'ok') throw new SafetyAnswerRefusedError(verdict)
    const built = new BuildSafetyDrill(this.board).execute(card.kind, card.source)
    // The card was built from this same position; it can only fail if the rules changed.
    if ('rejected' in built) throw new SafetyCardNotFoundError(cardId)
    const { drill } = built

    const grade = gradeSafetyAnswer(drill.answer, squares)
    return { ...grade, drill, ...practiceCard({ sm2: card.sm2, quality: SAFETY_QUALITY[grade.result], xp: (due) => safetyDrillXp(grade.result, due) }, { user, paid }, now) }
  }
}
