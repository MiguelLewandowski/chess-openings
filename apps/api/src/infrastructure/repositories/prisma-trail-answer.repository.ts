import { Injectable } from '@nestjs/common'
import { toKnowsMoves, type ITrailAnswerRepository, type KnowsMoves } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

@Injectable()
export class PrismaTrailAnswerRepository implements ITrailAnswerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findKnowsMoves(userId: string): Promise<KnowsMoves | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { knowsMoves: true } })
    return toKnowsMoves(user?.knowsMoves)
  }

  async saveKnowsMoves(userId: string, answer: KnowsMoves): Promise<void> {
    await this.prisma.user.updateMany({ where: { id: userId }, data: { knowsMoves: answer } })
  }
}
