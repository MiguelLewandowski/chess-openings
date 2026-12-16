import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { isSafetyKind, type ISafetyDrillRepository, type SafetyCardState } from '@chess-openings/domain'

@Injectable()
export class PrismaSafetyDrillRepository implements ISafetyDrillRepository {
  // The Nest client or a transaction's, like PrismaPuzzleRepository.
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async findState(userId: string, cardId: string): Promise<SafetyCardState | null> {
    const row = await this.prisma.safetyCard.findFirst({
      where: { id: cardId, userId },
      select: {
        id: true,
        kind: true,
        easinessFactor: true,
        interval: true,
        repetitions: true,
        nextReview: true,
        servedAt: true,
        puzzle: { select: { fen: true, moves: true } },
      },
    })
    if (!row || !isSafetyKind(row.kind)) return null
    return {
      id: row.id,
      kind: row.kind,
      source: { fen: row.puzzle.fen, moves: row.puzzle.moves.split(' ') },
      sm2: { easinessFactor: row.easinessFactor, interval: row.interval, repetitions: row.repetitions, nextReview: row.nextReview },
      servedAt: row.servedAt,
    }
  }
}
