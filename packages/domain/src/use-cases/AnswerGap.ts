import { positionKey } from '../entities/GameStart'
import { reviewDueFrom } from '../entities/UserProgress'
import type { IRepertoireRepository, RepertoireMoveSource } from '../repositories/IRepertoireRepository'
import type { PieceColor } from '../services/IGameHistorySource'
import type { IGamePositions } from '../services/IGamePositions'

export class RepertoireMoveRefusedError extends Error {
  constructor() {
    super('The line does not reach a position where this side can play the move.')
    this.name = 'RepertoireMoveRefusedError'
  }
}

export interface AnsweredGap {
  id: string
  san: string
  // When its practice starts.
  nextReview: Date
}

// The student chooses what to play in a position from now on. The browser only says how it got there
// and the move: the position comes from playing it again here. Choosing the same move twice keeps the
// one card and its dates; another move takes its place and starts over.
export class AnswerGap {
  constructor(
    private readonly positions: IGamePositions,
    private readonly repertoire: IRepertoireRepository,
  ) {}

  async execute(
    { userId, color, line, move, source }: { userId: string; color: PieceColor; line: readonly string[]; move: string; source: RepertoireMoveSource },
    now: Date = new Date(),
  ): Promise<AnsweredGap> {
    const played = this.positions.replay([...line, move])
    const before = this.positions.replay(line)
    if (!played || !before || (line.length % 2 === 0) !== (color === 'white')) throw new RepertoireMoveRefusedError()

    const san = played.moves[line.length]
    const key = positionKey(before.fen)
    const kept = await this.repertoire.findSan(userId, { color, key })
    // Chosen today, asked tomorrow: right after choosing there is nothing to remember yet.
    const saved = await this.repertoire.save(
      userId,
      { color, key, next: positionKey(played.fen), line: before.moves, san, source, chosenAt: now },
      kept === san ? null : reviewDueFrom(now, 1),
    )
    return { id: saved.id, san, nextReview: saved.nextReview }
  }
}
