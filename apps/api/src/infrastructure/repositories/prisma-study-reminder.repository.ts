import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { GUEST_EMAIL_DOMAIN, type IStudyReminderRepository, type Language, type ReminderCandidate } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'
import { dueReviewsWhere, findReviewScope } from '../due-reviews.query'
import { LINE_LESSON } from '../line-lesson.query'

@Injectable()
export class PrismaStudyReminderRepository implements IStudyReminderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCandidates(now: Date): Promise<ReminderCandidate[]> {
    // A cheap first cut (opted in, real e-mail, some practice row due); the exact count per
    // student then follows the review queue's own rule (active paths, courses they can open).
    const users = await this.prisma.user.findMany({
      where: {
        studyReminders: true,
        NOT: { email: { endsWith: `@${GUEST_EMAIL_DOMAIN}`, mode: 'insensitive' } },
        progress: { some: { nextReview: { lte: now }, exercise: { type: 'PRACTICE', retiredAt: null, lesson: LINE_LESSON } } },
      },
      select: { id: true, email: true, name: true, lastStudyDate: true },
    })

    const candidates: ReminderCandidate[] = []
    for (const user of users) {
      const scope = await findReviewScope(this.prisma, user.id)
      const due = await this.prisma.userProgress.findMany({
        where: dueReviewsWhere(user.id, scope, now),
        select: { nextReview: true, exercise: { select: { lesson: { select: { opening: { select: { name: true, language: true } } } } } } },
        orderBy: { nextReview: 'asc' },
      })
      if (due.length === 0) continue

      const perCourse = new Map<string, { count: number; language: Language }>()
      for (const { exercise } of due) {
        const { name, language } = exercise.lesson.opening
        const entry = perCourse.get(name) ?? { count: 0, language }
        entry.count++
        perCourse.set(name, entry)
      }
      const [courseName, course] = [...perCourse].sort((a, b) => b[1].count - a[1].count)[0]

      candidates.push({
        userId: user.id,
        email: user.email,
        name: user.name,
        lastStudyDate: user.lastStudyDate,
        dueCount: due.length,
        oldestDue: due[0].nextReview,
        courseName,
        courseLanguage: course.language,
      })
    }
    return candidates
  }

  async claim(userId: string, day: string): Promise<boolean> {
    try {
      await this.prisma.studyReminderSent.create({ data: { userId, day } })
      return true
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return false
      throw error
    }
  }

  async release(userId: string, day: string): Promise<void> {
    await this.prisma.studyReminderSent.deleteMany({ where: { userId, day } })
  }

  async setEnabled(userId: string, enabled: boolean): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({ where: { id: userId }, data: { studyReminders: enabled, remindersAskedAt: new Date() } })
    return count > 0
  }
}
