import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import { AccountNotDeletableError, DeleteOwnAccount, WrongPasswordError } from '@chess-openings/domain'
import { visibleTo } from '../../infrastructure/course-visibility.query'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaAccountRepository } from '../../infrastructure/repositories/prisma-account.repository'
import { BcryptPasswordHasher } from '../../infrastructure/services/bcrypt-password-hasher'
import { ACCOUNT_DATA, purchasesOf } from './account-data.query'

@Injectable()
export class AccountService {
  private readonly deleteOwnAccount: DeleteOwnAccount

  constructor(
    private readonly prisma: PrismaService,
    accounts: PrismaAccountRepository,
    passwords: BcryptPasswordHasher,
  ) {
    this.deleteOwnAccount = new DeleteOwnAccount(accounts, passwords)
  }

  // Read side (CQRS-lite).
  async data(userId: string) {
    const account = await this.prisma.user.findUnique({ where: { id: userId }, select: ACCOUNT_DATA })
    if (!account) throw new UnauthorizedException('User not found.')
    const purchases = await this.prisma.courseSale.findMany({
      where: purchasesOf(userId, account.email),
      select: { platform: true, orderId: true, status: true, course: true, email: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })
    const { progress, practiceSubmissions, productEvents } = account
    const visible = await this.visibleLessons(userId, [...[...progress, ...practiceSubmissions].map((row) => row.exercise.lesson.id), ...productEvents.map((event) => event.lessonId)])
    const named = <T extends { exercise: { lesson: { id: string } } }>(rows: T[]) => rows.map((row) => (visible.has(row.exercise.lesson.id) ? row : { ...row, exercise: null }))
    return {
      exportedAt: new Date().toISOString(),
      ...account,
      progress: named(progress),
      practiceSubmissions: named(practiceSubmissions),
      productEvents: productEvents.map((event) => ({ ...event, lessonId: event.lessonId && visible.has(event.lessonId) ? event.lessonId : null })),
      purchases,
    }
  }

  // What the student did in a course they can no longer see (a draft whose link was changed) is still
  // theirs: the rows stay in the file, without the name of the course.
  private async visibleLessons(userId: string, ids: (string | null)[]): Promise<Set<string>> {
    const lessons = await this.prisma.lesson.findMany({
      where: { id: { in: [...new Set(ids.filter((id) => id !== null))] }, opening: await visibleTo(this.prisma, userId) },
      select: { id: true },
    })
    return new Set(lessons.map((lesson) => lesson.id))
  }

  async delete(userId: string, password: string | null): Promise<void> {
    try {
      await this.deleteOwnAccount.execute({ userId, password })
    } catch (error) {
      if (error instanceof WrongPasswordError) throw new ForbiddenException({ code: 'WRONG_PASSWORD', message: error.message })
      if (error instanceof AccountNotDeletableError) throw new ConflictException({ code: 'ACCOUNT_NOT_DELETABLE', message: error.message })
      throw error
    }
  }
}
