import { BadRequestException, Injectable } from '@nestjs/common'
import { createHash } from 'crypto'
import {
  InvalidCourseRequestError,
  RequestCourse,
  type CourseRequestRanking,
  type PieceColor,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaCourseRequestRepository } from '../../infrastructure/repositories/prisma-course-request.repository'
import { getClientIpSecret } from '../../common/env'
import type { CreateCourseRequestDto } from './dto/course-request.dto'

const DAY_MS = 24 * 60 * 60 * 1000

@Injectable()
export class CourseRequestService {
  private readonly requestCourse: RequestCourse

  constructor(
    private readonly prisma: PrismaService,
    requests: PrismaCourseRequestRepository,
  ) {
    this.requestCourse = new RequestCourse(requests)
  }

  // `tracker` is the visitor's address (see trackerFor): only its keyed hash is stored.
  async request(dto: CreateCourseRequestDto, userId: string | null, tracker: string): Promise<{ created: boolean }> {
    const visitor = createHash('sha256').update(`${getClientIpSecret()}|${tracker}`).digest('hex').slice(0, 32)
    try {
      return await this.requestCourse.execute({ ...dto, userId, visitor })
    } catch (error) {
      if (error instanceof InvalidCourseRequestError) throw new BadRequestException(error.message)
      throw error
    }
  }

  // Read side (CQRS-lite): the most wanted courses first.
  async ranking(now = new Date()): Promise<CourseRequestRanking[]> {
    const since = new Date(now.getTime() - 30 * DAY_MS)
    const by = ['familyKey', 'color'] as const
    const [all, recent, players, spellings] = await Promise.all([
      this.prisma.courseRequest.groupBy({ by: [...by], _count: { _all: true }, _max: { createdAt: true } }),
      this.prisma.courseRequest.groupBy({ by: [...by], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.courseRequest.groupBy({ by: [...by, 'userId'], where: { userId: { not: null } } }),
      this.prisma.courseRequest.groupBy({ by: [...by, 'family'], _count: { _all: true } }),
    ])
    const key = (row: { familyKey: string; color: string }) => `${row.familyKey}|${row.color}`
    const count = <T extends { familyKey: string; color: string }>(rows: T[], weight: (row: T) => number) => {
      const map = new Map<string, number>()
      for (const row of rows) map.set(key(row), (map.get(key(row)) ?? 0) + weight(row))
      return map
    }
    const recentCount = count(recent, (row) => row._count._all)
    const playerCount = count(players, () => 1)
    const spelling = new Map<string, { family: string; n: number }>()
    for (const row of spellings) {
      const best = spelling.get(key(row))
      if (!best || row._count._all > best.n) spelling.set(key(row), { family: row.family, n: row._count._all })
    }

    return all
      .map((row) => ({
        family: spelling.get(key(row))?.family ?? row.familyKey,
        color: row.color as PieceColor,
        total: row._count._all,
        last30Days: recentCount.get(key(row)) ?? 0,
        signedInPlayers: playerCount.get(key(row)) ?? 0,
        lastRequestedAt: (row._max.createdAt ?? now).toISOString(),
      }))
      .sort((a, b) => b.last30Days - a.last30Days || b.total - a.total || b.lastRequestedAt.localeCompare(a.lastRequestedAt))
  }
}
