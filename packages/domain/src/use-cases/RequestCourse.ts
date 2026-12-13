import type { Language } from '../entities/Language'
import { COURSE_REQUEST_FAMILY_MAX, openingFamilyKey, openingFamilyOnly } from '../entities/CourseRequest'
import type { ICourseRequestRepository } from '../repositories/ICourseRequestRepository'
import type { GamePlatform, PieceColor } from '../services/IGameHistorySource'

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
  // Opaque id of an anonymous visitor (the API derives it from the address; never the raw IP).
  visitor: string
}

// "I want this course": a vote for a weakness the catalog has no course for. Counted once per
// person, opening and color a day, so a double click or a reload does not inflate the ranking.
export class RequestCourse {
  constructor(
    private readonly requests: ICourseRequestRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: RequestCourseInput): Promise<{ created: boolean }> {
    const family = openingFamilyOnly(input.family)
    if (!family) throw new InvalidCourseRequestError('família vazia')
    if (family.length > COURSE_REQUEST_FAMILY_MAX) throw new InvalidCourseRequestError('família longa demais')

    const created = await this.requests.recordOnce({
      family,
      familyKey: openingFamilyKey(family),
      color: input.color,
      platform: input.platform,
      language: input.language,
      userId: input.userId,
      requester: input.userId ? `user:${input.userId}` : `visitor:${input.visitor}`,
      day: this.now().toISOString().slice(0, 10),
    })
    return { created }
  }
}
