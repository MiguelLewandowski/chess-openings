import type { ITrailAnswerRepository } from '../repositories/ITrailAnswerRepository'
import { KNOWS_MOVES, type KnowsMoves } from '../read-models/trail.read-model'

export function toKnowsMoves(value: string | null | undefined): KnowsMoves | null {
  return KNOWS_MOVES.find((answer) => answer === value) ?? null
}

// "I already know how the pieces move", kept in the account so no other device asks again. Whoever
// answered it on the trail follows the trail: the first visit's answer, sent late or from another
// tab, does not take them off it.
export class AnswerKnowsMoves {
  constructor(private readonly answers: ITrailAnswerRepository) {}

  async execute(userId: string, answer: KnowsMoves): Promise<void> {
    const current = await this.answers.findKnowsMoves(userId)
    if (current === answer || current === 'trail') return
    await this.answers.saveKnowsMoves(userId, answer)
  }
}
