import type { Prisma } from '@prisma/client'
import { saleTally, type SaleTally } from '@chess-openings/domain'
import type { PrismaService } from './prisma.service'

export async function tallySales(prisma: PrismaService, where: Prisma.CourseSaleWhereInput): Promise<SaleTally> {
  const rows = await prisma.courseSale.groupBy({ by: ['status'], where, _count: { _all: true } })
  const count = (status: 'APPROVED' | 'REVERSED') => rows.find((row) => row.status === status)?._count._all ?? 0
  return saleTally({ approved: count('APPROVED'), reversed: count('REVERSED') })
}
