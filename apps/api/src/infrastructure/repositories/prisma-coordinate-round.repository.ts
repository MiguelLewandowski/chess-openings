import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { CoordinateXpEntry, ICoordinateRoundRepository } from '@chess-openings/domain'

@Injectable()
export class PrismaCoordinateRoundRepository implements ICoordinateRoundRepository {
  // The Nest client or a transaction's, like PrismaPuzzleRepository.
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async xpSince(userId: string, since: Date): Promise<CoordinateXpEntry[]> {
    const rows = await this.prisma.coordinateRound.findMany({ where: { userId, xpEarned: { gt: 0 }, createdAt: { gte: since } }, select: { createdAt: true, xpEarned: true } })
    return rows.map((r) => ({ at: r.createdAt, xp: r.xpEarned }))
  }
}
