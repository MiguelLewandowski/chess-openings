import type { Language } from '../entities/Language'
import { COURSE_REQUEST_FAMILY_MAX, openingFamilyKey, openingFamilyOnly } from '../entities/CourseRequest'
import { metricsDay } from '../metrics/ProductEvent'
import type { ICourseRequestRepository } from '../repositories/ICourseRequestRepository'
import type { GamePlatform, PieceColor } from '../services/IGameHistorySource'
import type { IVisitorHasher } from '../services/IVisitorHasher'

export class InvalidCourseRequestError extends Error {
  constructor(reason: string) {
    super(`Pedido de curso inválido: ${reason}`)
  }
}

export interface RequestCourseInput {
  family: string
  color: PieceColor
  platform: GamePlatform
  language: Language
  userId: string | null
  // Only to tell two anonymous visitors apart on the day of the request: never stored.
  address: string
}

// "I want this course": a vote for a weakness the catalog has no course for. Counted once per
// person, opening and color a day, so a double click or a reload does not inflate the ranking.
export class RequestCourse {
  constructor(
    private readonly requests: ICourseRequestRepository,
    private readonly visitors: IVisitorHasher,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: RequestCourseInput): Promise<{ created: boolean }> {
    const family = openingFamilyOnly(input.family)
    if (!family) throw new InvalidCourseRequestError('família vazia')
    if (family.length > COURSE_REQUEST_FAMILY_MAX) throw new InvalidCourseRequestError('família longa demais')

    const day = metricsDay(this.now())
    const requester = input.userId ? `user:${input.userId}` : await this.visitorOf(day, input.address)
    if (!requester) return { created: false }

    const created = await this.requests.recordOnce({
      family,
      familyKey: openingFamilyKey(family),
      color: input.color,
      platform: input.platform,
      language: input.language,
      userId: input.userId,
      requester,
      day,
    })
    return { created }
  }

  // Its own prefix, so the code never equals the one the visit of the same address got that day.
  private async visitorOf(day: string, address: string): Promise<string | null> {
    const hashes = await this.visitors.hash(day, `course-request|${address}`, '')
    return hashes && `visitor:${hashes.address}`
  }
}
