import { Injectable } from '@nestjs/common'
import type { IAccountRepository, OwnAccount } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'
import { deleteStudents } from './delete-students'

@Injectable()
export class PrismaAccountRepository implements IAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string): Promise<OwnAccount | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, password: true } })
    return user && { id: user.id, email: user.email, role: user.role, passwordHash: user.password }
  }

  async delete(userId: string): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        // The lock every study write takes: what a tab still open is earning lands before, and goes too.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
        const [codes, classes] = await Promise.all([
          tx.accessCode.count({ where: { createdById: userId } }),
          tx.classroom.count({ where: { teacherId: userId } }),
        ])
        if (codes + classes > 0) return false
        await deleteStudents(tx, [userId])
        return true
      },
      { timeout: 15_000 },
    )
  }
}
