import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { INITIAL_SM2_STATE, type ChosenMove, type IRepertoireRepository, type PieceColor, type RepertoireMoveState } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

@Injectable()
export class PrismaRepertoireRepository implements IRepertoireRepository {
  // The Nest client or a transaction's, like PrismaPuzzleRepository.
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async findSan(userId: string, { color, key }: { color: PieceColor; key: string }): Promise<string | null> {
    const row = await this.prisma.repertoireMove.findUnique({ where: { userId_color_positionKey: { userId, color, positionKey: key } }, select: { san: true } })
    return row?.san ?? null
  }

  async save(userId: string, { color, key, next, line, san, source, chosenAt }: ChosenMove, nextReview: Date | null): Promise<{ id: string; nextReview: Date }> {
    const move = { nextKey: next, line: line.join(' '), san, source, chosenAt }
    return this.prisma.repertoireMove.upsert({
      where: { userId_color_positionKey: { userId, color, positionKey: key } },
      create: { userId, color, positionKey: key, ...move, nextReview: nextReview ?? chosenAt },
      // A card on the board while the move changes is of the old one: its answer no longer counts.
      update: nextReview ? { ...move, ...INITIAL_SM2_STATE, nextReview, servedAt: null } : move,
      select: { id: true, nextReview: true },
    })
  }

  async findState(userId: string, moveId: string): Promise<RepertoireMoveState | null> {
    const row = await this.prisma.repertoireMove.findFirst({
      where: { id: moveId, userId },
      select: { id: true, easinessFactor: true, interval: true, repetitions: true, nextReview: true, servedAt: true },
    })
    if (!row) return null
    const { id, servedAt, ...sm2 } = row
    return { id, sm2, servedAt }
  }
}
