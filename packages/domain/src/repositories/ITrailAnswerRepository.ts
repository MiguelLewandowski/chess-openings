import type { KnowsMoves } from '../read-models/trail.read-model'

export interface ITrailAnswerRepository {
  findKnowsMoves(userId: string): Promise<KnowsMoves | null>
  saveKnowsMoves(userId: string, answer: KnowsMoves): Promise<void>
}
