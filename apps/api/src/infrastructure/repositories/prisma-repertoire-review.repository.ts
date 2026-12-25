import { Injectable } from '@nestjs/common'
import type { AnswerReview, IRepertoireReviewRepository, PieceColor, ReadyMove } from '@chess-openings/domain'
import { bringLineBack } from '../bring-line-back'
import { PrismaService } from '../prisma.service'
import { findStudentRepertoire } from '../student-repertoire.query'

@Injectable()
export class PrismaRepertoireReviewRepository implements IRepertoireReviewRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findReviews(userId: string, positions: readonly { color: PieceColor; key: string }[]): Promise<(AnswerReview | null)[]> {
    const { answers } = await findStudentRepertoire(this.prisma, userId)
    return Promise.all(
      positions.map(({ color, key }) => {
        const answer = answers[color].get(key)
        if (!answer) return null
        return answer.from === 'own' ? this.ownReview(answer) : this.lessonReview(userId, answer)
      }),
    )
  }

  private async ownReview({ moveId, san }: Extract<ReadyMove, { from: 'own' }>): Promise<AnswerReview | null> {
    const row = await this.prisma.repertoireMove.findUnique({
      where: { id: moveId },
      select: { nextReview: true, chosenAt: true, attempts: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } } },
    })
    if (!row) return null
    const practised = row.attempts[0]?.createdAt
    return { card: { kind: 'own', moveId }, san, nextReview: row.nextReview, seenAt: practised && practised > row.chosenAt ? practised : row.chosenAt }
  }

  private async lessonReview(userId: string, { lessonId, san }: Extract<ReadyMove, { from: 'course' }>): Promise<AnswerReview | null> {
    const row = await this.prisma.userProgress.findFirst({
      where: { userId, exercise: { lessonId, type: 'PRACTICE', cardKind: null, retiredAt: null } },
      select: { exerciseId: true, nextReview: true, updatedAt: true },
    })
    return row && { card: { kind: 'lesson', exerciseId: row.exerciseId }, san, nextReview: row.nextReview, seenAt: row.updatedAt }
  }

  async bringForward(userId: string, card: AnswerReview['card'], nextReview: Date, now: Date): Promise<void> {
    if (card.kind === 'own') {
      await this.prisma.repertoireMove.updateMany({ where: { id: card.moveId, userId }, data: { nextReview } })
      return
    }
    await bringLineBack(this.prisma, userId, { exerciseId: card.exerciseId, nextReview }, now)
  }
}
