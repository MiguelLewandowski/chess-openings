import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { addDays, ERROR_LIST_DAYS, metricsDay, TellHouseOfErrors, type AppErrorList, type ErrorOrigin, type IMailer } from '@chess-openings/domain'
import { getAppVersion, getWebOrigin } from '../../common/env'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaAppErrorRepository } from '../../infrastructure/repositories/prisma-app-error.repository'
import { MAILER } from '../../infrastructure/services/mailer'

const LISTED = 100
const DAY_MS = 24 * 60 * 60 * 1000

// Composition root of the owner's warning, plus the admin read (CQRS-lite).
@Injectable()
export class AppErrorService {
  private readonly tellHouse: TellHouseOfErrors

  constructor(
    private readonly prisma: PrismaService,
    errors: PrismaAppErrorRepository,
    @Inject(MAILER) mailer: IMailer,
  ) {
    this.tellHouse = new TellHouseOfErrors(errors, mailer)
  }

  tell(): Promise<number> {
    return this.tellHouse.execute(getWebOrigin())
  }

  async list(now = new Date()): Promise<AppErrorList> {
    const lately = { gte: new Date(now.getTime() - ERROR_LIST_DAYS * DAY_MS) }
    const day = { gte: addDays(metricsDay(now), -(ERROR_LIST_DAYS - 1)) }
    const [errors, solved] = await Promise.all([
      this.prisma.appError.findMany({
        where: { solvedAt: null, lastSeenAt: lately },
        orderBy: { lastSeenAt: 'desc' },
        take: LISTED,
        select: {
          id: true, origin: true, place: true, kind: true, message: true, trace: true, version: true, firstSeenAt: true, lastSeenAt: true, total: true, returnedAt: true,
          days: { where: { day }, select: { times: true } },
          _count: { select: { people: { where: { day } } } },
        },
      }),
      this.prisma.appError.count({ where: { solvedAt: { not: null }, lastSeenAt: lately } }),
    ])
    return {
      errors: errors.map(({ days, _count, origin, firstSeenAt, lastSeenAt, returnedAt, ...error }) => ({
        ...error,
        origin: origin as ErrorOrigin,
        firstSeenAt: firstSeenAt.toISOString(),
        lastSeenAt: lastSeenAt.toISOString(),
        returnedAt: returnedAt?.toISOString() ?? null,
        lately: days.reduce((sum, { times }) => sum + times, 0),
        people: _count.people,
      })),
      solved,
    }
  }

  async solve(id: string): Promise<void> {
    const { count } = await this.prisma.appError.updateMany({ where: { id }, data: { solvedAt: new Date(), solvedIn: getAppVersion() } })
    if (count === 0) throw new NotFoundException('Error not found.')
  }
}
