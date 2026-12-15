import { Injectable } from '@nestjs/common'
import { createHash, randomBytes } from 'crypto'
import type { IVisitorHasher, VisitorHashes } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

const sha = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 32)

// Plausible's scheme: hash(salt of the day + address + browser). The salt is random, kept in
// the database so every API instance agrees on it, and deleted once its day is over, so an
// old hash can no longer be matched to an address.
@Injectable()
export class DailyVisitorHasher implements IVisitorHasher {
  constructor(private readonly prisma: PrismaService) {}

  async hash(day: string, ip: string, userAgent: string): Promise<VisitorHashes | null> {
    const salt = await this.saltOf(day)
    if (!salt) return null
    return { visitor: sha(`${salt}|${ip}|${userAgent}`), address: sha(`${salt}|${ip}`) }
  }

  // Called on writes and on the owner's reads, so an old salt does not outlive a quiet day.
  async forgetSaltsBefore(day: string): Promise<void> {
    await this.prisma.visitorSalt.deleteMany({ where: { day: { lt: day } } })
  }

  private async saltOf(day: string): Promise<string | null> {
    const known = await this.prisma.visitorSalt.findUnique({ where: { day } })
    if (known) return known.salt
    // A request that started before midnight and arrives after it must not bring back a salt
    // that was already thrown away (its old hashes could be recomputed again).
    const newer = await this.prisma.visitorSalt.count({ where: { day: { gt: day } } })
    if (newer > 0) return null
    // Two instances may race on the first visit of the day: the loser reads the winner's salt.
    await this.prisma.visitorSalt.createMany({ data: [{ day, salt: randomBytes(32).toString('hex') }], skipDuplicates: true })
    await this.forgetSaltsBefore(day)
    return (await this.prisma.visitorSalt.findUniqueOrThrow({ where: { day } })).salt
  }
}
