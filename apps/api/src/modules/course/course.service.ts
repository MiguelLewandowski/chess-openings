import { BadGatewayException, BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import {
  CourseNotFoundError,
  DraftLessonNotFoundError,
  EditCourseOffer,
  OfferWithoutNameError,
  OpenCoursePreview,
  PreviewLinkInvalidError,
  PriceWithoutAddressError,
  RenewPreviewLink,
  SendPreviewNote,
  SetCourseStatus,
  courseKeyOf,
  familyNameOf,
  type CourseDraftState,
  type CourseOffer,
  type CourseOfferInput,
  type CoursePreview,
  type CourseStatus,
  type IMailer,
} from '@chess-openings/domain'
import { CatalogCache } from '../../infrastructure/catalog.cache'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaCourseAccessRepository, courseWhere } from '../../infrastructure/repositories/prisma-course-access.repository'
import { PrismaCourseDraftRepository } from '../../infrastructure/repositories/prisma-course-draft.repository'
import { PrismaCourseOfferRepository, findCourseOffer } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { MAILER } from '../../infrastructure/services/mailer'
import { SecretTokensService } from '../../infrastructure/services/secret-tokens.service'
import { getWebOrigin } from '../../common/env'
import { OpeningService } from '../opening/opening.service'
import type { AdminCourseDto, CourseContentDto, PreviewNoteDto } from './dto/course.dto'

function toHttp(error: unknown): unknown {
  if (error instanceof CourseNotFoundError) return new NotFoundException({ code: 'COURSE_NOT_FOUND', message: error.message })
  if (error instanceof PreviewLinkInvalidError) return new NotFoundException({ code: 'PREVIEW_LINK_INVALID', message: error.message })
  if (error instanceof OfferWithoutNameError || error instanceof PriceWithoutAddressError) {
    return new BadRequestException({ code: 'OFFER_INCOMPLETE', message: error.message })
  }
  return error
}

const nameOf = (opening: { name: string; family: string | null }) => (opening.family ? familyNameOf(opening.name) : opening.name)

// Composition root of the draft use cases, plus the admin's list of courses (CQRS-lite).
@Injectable()
export class CourseService {
  private readonly setCourseStatus: SetCourseStatus
  private readonly renewPreviewLink: RenewPreviewLink
  private readonly openCoursePreview: OpenCoursePreview
  private readonly editCourseOffer: EditCourseOffer
  private readonly sendPreviewNote: SendPreviewNote
  private readonly logger = new Logger('CoursePreview')

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCache,
    private readonly drafts: PrismaCourseDraftRepository,
    private readonly offers: PrismaCourseOfferRepository,
    private readonly openings: OpeningService,
    access: PrismaCourseAccessRepository,
    secrets: SecretTokensService,
    @Inject(MAILER) mailer: IMailer,
  ) {
    this.setCourseStatus = new SetCourseStatus(drafts, secrets)
    this.renewPreviewLink = new RenewPreviewLink(drafts, secrets)
    this.openCoursePreview = new OpenCoursePreview(drafts, access)
    this.editCourseOffer = new EditCourseOffer(offers)
    this.sendPreviewNote = new SendPreviewNote(drafts, mailer)
  }

  // Every course, drafts included: the one list where they show. The paths of a family are one course.
  async list(): Promise<AdminCourseDto[]> {
    const [openings, holders] = await Promise.all([
      this.prisma.opening.findMany({
        orderBy: { name: 'asc' },
        select: {
          name: true, slug: true, family: true, language: true, isTutorial: true, status: true, previewKey: true,
          accessMode: true, freeLessonCount: true, _count: { select: { lessons: { where: { retiredAt: null } } } },
        },
      }),
      this.prisma.courseAccess.groupBy({ by: ['course'], where: { source: { not: 'PREVIEW' } }, _count: { _all: true } }),
    ])
    const held = new Map(holders.map((row) => [row.course, row._count._all]))
    const courses = new Map<string, AdminCourseDto>()
    for (const opening of openings) {
      const course = courseKeyOf(opening)
      if (courses.has(course)) continue
      const { language, isTutorial, status, previewKey, accessMode: mode, freeLessonCount, _count } = opening
      courses.set(course, {
        course, name: nameOf(opening), language, isTutorial, status, previewKey, mode, freeLessonCount,
        lessonCount: _count.lessons,
        holders: held.get(course) ?? 0,
      })
    }
    return [...courses.values()]
  }

  async setStatus(course: string, status: CourseStatus): Promise<CourseDraftState> {
    return this.change(() => this.setCourseStatus.execute({ course, status }))
  }

  async renewLink(course: string): Promise<CourseDraftState> {
    return this.change(() => this.renewPreviewLink.execute(course))
  }

  async content(course: string): Promise<CourseContentDto> {
    const [offer, lessons] = await Promise.all([
      findCourseOffer(this.prisma, course),
      this.prisma.lesson.findMany({
        where: { retiredAt: null, opening: courseWhere(course) },
        orderBy: [{ opening: { name: 'asc' } }, { order: 'asc' }],
        select: { id: true, title: true, videoUrl: true },
      }),
    ])
    if (lessons.length === 0 && !(await this.offers.courseExists(course))) throw toHttp(new CourseNotFoundError(course))
    return { offer, lessons }
  }

  async editOffer(course: string, input: CourseOfferInput): Promise<CourseOffer> {
    return this.change(() => this.editCourseOffer.execute(course, input))
  }

  async setVideo(lessonId: string, videoUrl: string): Promise<void> {
    if (!(await this.offers.setLessonVideo(lessonId, videoUrl.trim() || null))) throw new NotFoundException(`Lesson '${lessonId}' not found.`)
  }

  // The book the link opens, for its page: no account yet, nothing granted. A published course has a
  // page of its own.
  async preview(key: string): Promise<CoursePreview> {
    const draft = await this.drafts.findByPreviewKey(key)
    if (!draft) throw toHttp(new PreviewLinkInvalidError())
    const { course, status } = draft
    return { course, status, book: status === 'DRAFT' ? await this.openings.findDraft(course) : null }
  }

  // Awaited: whoever wrote it keeps the text when it does not leave.
  async note(userId: string, { lessonId, move, fen, text }: PreviewNoteDto): Promise<void> {
    try {
      await this.sendPreviewNote.execute({ userId, lessonId, move: move ?? null, fen: fen ?? null, text, webUrl: getWebOrigin() })
    } catch (error) {
      if (error instanceof DraftLessonNotFoundError) throw new NotFoundException(error.message)
      this.logger.error(`A note about lesson ${lessonId} could not be e-mailed.`, error instanceof Error ? error.stack : undefined)
      throw new BadGatewayException({ code: 'NOTE_NOT_SENT', message: 'The note could not be sent.' })
    }
  }

  async openPreview(userId: string, previewKey: string): Promise<{ course: string }> {
    try {
      return await this.openCoursePreview.execute({ userId, previewKey })
    } catch (error) {
      throw toHttp(error)
    }
  }

  private async change<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (error) {
      throw toHttp(error)
    } finally {
      this.catalog.clear()
    }
  }
}
