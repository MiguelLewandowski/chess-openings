import { BUY_PLACES, MAX_VISITORS_PER_ADDRESS, isLikelyBot, metricsDay, type ProductEvent, type ProductEventType, type VisitSource, type VisitorEventType } from '../metrics/ProductEvent'
import type { IProductEventRepository } from '../repositories/IProductEventRepository'
import type { IVisitorHasher } from '../services/IVisitorHasher'

export class InvalidProductEventError extends Error {
  constructor(reason: string) {
    super(`Evento inválido: ${reason}`)
  }
}

export interface RecordProductEventInput {
  type: ProductEventType
  userId?: string | null
  lessonId?: string | null
  // Only for a visitor event, and only to compute the day's hash: neither is stored.
  ip?: string | null
  userAgent?: string | null
  // Only for a visit and for the page of a course.
  source?: VisitSource | null
  // Only for course_view and buy_click. One that does not exist is not recorded, and is no error:
  // these come along with what the person is doing.
  course?: string | null
  place?: string | null
}

// Records one usage event for the owner's numbers, at most once per key (see ProductEvent).
export class RecordProductEvent {
  constructor(
    private readonly events: IProductEventRepository,
    private readonly visitors: IVisitorHasher,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: RecordProductEventInput): Promise<{ recorded: boolean }> {
    const day = metricsDay(this.now())
    const event = await this.build(day, input)
    if (!event) return { recorded: false }
    return { recorded: await this.events.recordOnce(event) }
  }

  private async build(day: string, input: RecordProductEventInput): Promise<ProductEvent | null> {
    switch (input.type) {
      case 'visit':
      case 'demo_done':
      case 'diagnosis_ready':
        return this.visitorEvent(day, input.type, input, { course: null, place: null })
      case 'course_view': {
        const course = input.course ? await this.events.publishedCourse(input.course) : null
        return course ? this.visitorEvent(day, input.type, input, { course, place: null }) : null
      }
      case 'buy_click': {
        const place = BUY_PLACES.find((each) => each === input.place)
        const course = place && input.course ? await this.events.publishedCourse(input.course) : null
        return place && course ? this.visitorEvent(day, input.type, input, { course, place }) : null
      }
      case 'lesson_start': {
        if (!input.userId) throw new InvalidProductEventError('início de lição sem conta')
        if (!input.lessonId) throw new InvalidProductEventError('início de lição sem lição')
        if (!(await this.events.lessonExists(input.lessonId))) throw new InvalidProductEventError('lição inexistente')
        return {
          type: 'lesson_start',
          day,
          key: `lesson_start:${day}:${input.userId}:${input.lessonId}`,
          visitor: null,
          address: null,
          source: null,
          course: null,
          place: null,
          userId: input.userId,
          lessonId: input.lessonId,
        }
      }
      case 'session_done': {
        if (!input.userId) throw new InvalidProductEventError('dia feito sem conta')
        return { type: 'session_done', day, key: `session_done:${day}:${input.userId}`, visitor: null, address: null, source: null, course: null, place: null, userId: input.userId, lessonId: null }
      }
      case 'signup': {
        if (!input.userId) throw new InvalidProductEventError('cadastro sem conta')
        return { type: 'signup', day, key: `signup:${input.userId}`, visitor: null, address: null, source: null, course: null, place: null, userId: input.userId, lessonId: null }
      }
    }
  }

  private async visitorEvent(
    day: string,
    type: VisitorEventType,
    input: RecordProductEventInput,
    about: Pick<ProductEvent, 'course' | 'place'>,
  ): Promise<ProductEvent | null> {
    if (!input.ip) throw new InvalidProductEventError('visita sem endereço')
    if (isLikelyBot(input.userAgent)) return null
    const hashes = await this.visitors.hash(day, input.ip, input.userAgent ?? '')
    if (!hashes) return null
    const { visitor, address } = hashes
    if ((await this.events.countVisitors({ type, day, address, ...about })) >= MAX_VISITORS_PER_ADDRESS) return null
    const key = [type, day, visitor, about.course, about.place].filter(Boolean).join(':')
    const source = type === 'visit' || type === 'course_view' ? (input.source ?? null) : null
    return { type, day, key, visitor, address, source, ...about, userId: null, lessonId: null }
  }
}
