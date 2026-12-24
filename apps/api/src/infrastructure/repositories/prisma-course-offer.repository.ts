import { Injectable } from '@nestjs/common'
import type { CourseOffer, ICourseOfferRepository } from '@chess-openings/domain'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { courseWhere } from './prisma-course-access.repository'

@Injectable()
export class PrismaCourseOfferRepository implements ICourseOfferRepository {
  constructor(private readonly prisma: PrismaService) {}

  async courseExists(course: string): Promise<boolean> {
    return (await this.prisma.opening.count({ where: courseWhere(course) })) > 0
  }

  async save(course: string, { author, buyUrl, priceText }: CourseOffer): Promise<void> {
    const data = {
      authorName: author?.name ?? null,
      authorPhoto: author?.photo ?? null,
      authorBio: author?.bio ?? null,
      authorLinks: author?.links ?? [],
      buyUrl,
      priceText,
    }
    await this.prisma.courseOffer.upsert({ where: { course }, create: { course, ...data }, update: data })
  }

  async setLessonVideo(lessonId: string, videoUrl: string | null): Promise<boolean> {
    return (await this.prisma.lesson.updateMany({ where: { id: lessonId }, data: { videoUrl } })).count > 0
  }
}

// Reads go straight to the table: the course page, the locked lesson and the admin's form.
export async function findCourseOffer(db: Prisma.TransactionClient, course: string): Promise<CourseOffer | null> {
  const row = await db.courseOffer.findUnique({ where: { course } })
  if (!row || (!row.authorName && !row.buyUrl)) return null
  const { authorName, authorPhoto, authorBio, authorLinks, buyUrl, priceText } = row
  return { author: authorName ? { name: authorName, photo: authorPhoto, bio: authorBio, links: authorLinks } : null, buyUrl, priceText }
}
