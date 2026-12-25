import { Injectable } from '@nestjs/common'
import type { AppErrorOccurrence, IAppErrorRepository, UntoldError } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

@Injectable()
export class PrismaAppErrorRepository implements IAppErrorRepository {
  constructor(private readonly prisma: PrismaService) {}

  async isKnown(fingerprint: string): Promise<boolean> {
    return (await this.prisma.appError.count({ where: { fingerprint } })) > 0
  }

  countNewSince(date: Date): Promise<number> {
    return this.prisma.appError.count({ where: { firstSeenAt: { gte: date } } })
  }

  async add({ failure, at, day, person }: AppErrorOccurrence): Promise<void> {
    const { fingerprint, trace, version, ...what } = failure
    await this.prisma.$transaction(async (tx) => {
      await tx.appError.updateMany({ where: { fingerprint, solvedAt: { not: null } }, data: { solvedAt: null, returnedAt: at } })
      const { id: errorId } = await tx.appError.upsert({
        where: { fingerprint },
        create: { fingerprint, ...what, trace, version, total: 1, firstSeenAt: at, lastSeenAt: at },
        // The stack goes with the version: line numbers of another deploy would mislead.
        update: { total: { increment: 1 }, lastSeenAt: at, version, trace: trace ?? undefined },
        select: { id: true },
      })
      await tx.appErrorDay.upsert({
        where: { errorId_day: { errorId, day } },
        create: { errorId, day, times: 1 },
        update: { times: { increment: 1 } },
      })
      if (person) await tx.appErrorPerson.createMany({ data: [{ errorId, day, person }], skipDuplicates: true })
    })
  }

  async findUntold(): Promise<UntoldError[]> {
    const errors = await this.prisma.appError.findMany({
      where: { solvedAt: null, OR: [{ toldAt: null }, { returnedAt: { not: null } }] },
      orderBy: { firstSeenAt: 'asc' },
      select: { id: true, place: true, firstSeenAt: true, total: true, toldAt: true, returnedAt: true, _count: { select: { people: true } } },
    })
    return errors.map(({ _count, ...error }) => ({ ...error, people: _count.people }))
  }

  async alertsSince(date: Date): Promise<Date[]> {
    const alerts = await this.prisma.appError.findMany({ where: { toldAt: { gte: date } }, distinct: ['toldAt'], select: { toldAt: true } })
    return alerts.flatMap(({ toldAt }) => (toldAt ? [toldAt] : []))
  }

  async claimAlert({ id, toldAt }: UntoldError, now: Date): Promise<boolean> {
    return (await this.prisma.appError.updateMany({ where: { id, toldAt }, data: { toldAt: now } })).count === 1
  }

  async releaseAlert({ id, toldAt }: UntoldError, claimedAt: Date): Promise<void> {
    await this.prisma.appError.updateMany({ where: { id, toldAt: claimedAt }, data: { toldAt } })
  }
}
