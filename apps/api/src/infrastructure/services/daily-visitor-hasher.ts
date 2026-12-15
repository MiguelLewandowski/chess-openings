import { Injectable } from '@nestjs/common'
import { createHash, randomBytes } from 'crypto'
import type { IVisitorHasher } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

// Plausible's scheme: hash(salt of the day + address + browser). The salt is random, kept in
// the database so every API instance agrees on it, and deleted once its day is over, so an
// old hash can no longer be matched to an address.
@Injectable()
export class DailyVisitorHasher implements IVisitorHasher {
  constructor(private readonly prisma: PrismaService) {}

  async hash(day: string, ip: string, userAgent: string): Promise<string> {
    const salt = await this.saltOf(day)
    return createHash('sha256').update(`${salt}|${ip}|${userAgent}`).digest('hex').slice(0, 32)
  }

  private async saltOf(day: string): Promise<string> {
    const known = await this.prisma.visitorSalt.findUnique({ where: { day } })
    if (known) return known.salt
    // Two instances may race on the first visit of the day: the loser reads the winner's salt.
    await this.prisma.visitorSalt.createMany({ data: [{ day, salt: randomBytes(32).toString('hex') }], skipDuplicates: true })
    await this.prisma.visitorSalt.deleteMany({ where: { day: { lt: day } } })
    return (await this.prisma.visitorSalt.findUniqueOrThrow({ where: { day } })).salt
  }
}
