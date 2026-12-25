import { randomBytes } from 'crypto'
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  AccessCodeExhaustedError,
  AccessCodeExpiredError,
  AccessCodeInvalidError,
  AccessCodeRefundedError,
  CourseNotFoundError,
  GenerateAccessCodes,
  GrantCourseAccess,
  GuestCannotRedeemError,
  InvalidAccessCodeBatchError,
  RedeemAccessCode,
  RevokeCourseAccess,
  accessCodeStatus,
  familyNameOf,
  isGuestEmail,
  normalizeAccessCode,
} from '@chess-openings/domain'
import { CatalogCache } from '../../infrastructure/catalog.cache'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaAccessCodeRepository } from '../../infrastructure/repositories/prisma-access-code.repository'
import { PrismaCourseAccessRepository, courseWhere } from '../../infrastructure/repositories/prisma-course-access.repository'
import type {
  AccessCodeDto,
  AccessCodePreviewDto,
  CourseAccessModeDto,
  GenerateAccessCodesDto,
  RedeemAccessCodeResponseDto,
} from './dto/access.dto'

// The web tells the errors apart by `code`, not by the (Portuguese) message.
function toHttp(error: unknown): unknown {
  if (error instanceof AccessCodeInvalidError) return new NotFoundException({ code: 'ACCESS_CODE_INVALID', message: error.message })
  if (error instanceof AccessCodeExpiredError) return new GoneException({ code: 'ACCESS_CODE_EXPIRED', message: error.message })
  if (error instanceof AccessCodeRefundedError) return new GoneException({ code: 'ACCESS_CODE_REFUNDED', message: error.message })
  if (error instanceof AccessCodeExhaustedError) return new ConflictException({ code: 'ACCESS_CODE_EXHAUSTED', message: error.message })
  if (error instanceof GuestCannotRedeemError) return new ForbiddenException({ code: 'GUEST_CANNOT_REDEEM', message: error.message })
  if (error instanceof CourseNotFoundError) return new NotFoundException({ code: 'COURSE_NOT_FOUND', message: error.message })
  if (error instanceof InvalidAccessCodeBatchError) return new BadRequestException(error.message)
  return error
}

// Composition root of the access use cases, plus the admin reads (CQRS-lite).
@Injectable()
export class AccessService {
  private readonly redeemAccessCode: RedeemAccessCode
  private readonly generateAccessCodes: GenerateAccessCodes
  private readonly grantCourseAccess: GrantCourseAccess
  private readonly revokeCourseAccess: RevokeCourseAccess

  constructor(
    private readonly prisma: PrismaService,
    codeRepo: PrismaAccessCodeRepository,
    accessRepo: PrismaCourseAccessRepository,
    private readonly catalog: CatalogCache,
  ) {
    this.redeemAccessCode = new RedeemAccessCode(codeRepo, accessRepo)
    this.generateAccessCodes = new GenerateAccessCodes(codeRepo, accessRepo, (size) => randomBytes(size))
    this.grantCourseAccess = new GrantCourseAccess(accessRepo)
    this.revokeCourseAccess = new RevokeCourseAccess(accessRepo)
  }

  async redeem(user: { userId: string; email: string }, code: string): Promise<RedeemAccessCodeResponseDto> {
    try {
      const result = await this.redeemAccessCode.execute({ userId: user.userId, isGuest: isGuestEmail(user.email), code })
      return { ...result, courseName: await this.courseName(result.course) }
    } catch (error) {
      throw toHttp(error)
    }
  }

  // What a code opens, for whoever holds it but has not signed in yet. Spends no use.
  async preview(code: string): Promise<AccessCodePreviewDto> {
    const normalized = normalizeAccessCode(code)
    const found = normalized ? await this.prisma.accessCode.findUnique({ where: { code: normalized } }) : null
    if (!found) throw toHttp(new AccessCodeInvalidError())
    return { course: found.course, status: accessCodeStatus(found, new Date()) }
  }

  async generate(createdById: string, dto: GenerateAccessCodesDto): Promise<{ code: string }[]> {
    try {
      const batch = await this.generateAccessCodes.execute({
        course: dto.course,
        count: dto.count,
        maxUses: dto.maxUses,
        expiresAt: dto.expiresAt ?? null,
        createdById,
        note: dto.note?.trim() || null,
      })
      return batch.map(({ code }) => ({ code }))
    } catch (error) {
      throw toHttp(error)
    }
  }

  async listCodes(course: string): Promise<AccessCodeDto[]> {
    const codes = await this.prisma.accessCode.findMany({
      where: { course },
      orderBy: [{ createdAt: 'desc' }, { code: 'asc' }],
      select: {
        code: true, course: true, maxUses: true, usedCount: true, expiresAt: true, note: true, createdAt: true,
        accesses: { select: { user: { select: { email: true } } } },
      },
    })
    return codes.map(({ accesses, ...code }) => ({ ...code, redeemedBy: accesses.map((access) => access.user.email) }))
  }

  // Every path of a family is the same course, so they all change together.
  async setMode(course: string, dto: CourseAccessModeDto): Promise<{ course: string; mode: string; freeLessonCount: number }> {
    const data = { accessMode: dto.mode, ...(dto.freeLessonCount !== undefined && { freeLessonCount: dto.freeLessonCount }) }
    const { count } = await this.prisma.opening.updateMany({ where: courseWhere(course), data })
    this.catalog.clear()
    if (count === 0) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: `O curso '${course}' não existe.` })
    const opening = await this.prisma.opening.findFirstOrThrow({ where: courseWhere(course), select: { freeLessonCount: true } })
    return { course, mode: dto.mode, freeLessonCount: opening.freeLessonCount }
  }

  async grant(email: string, course: string): Promise<void> {
    try {
      await this.grantCourseAccess.execute({ userId: await this.userIdByEmail(email), course })
    } catch (error) {
      throw toHttp(error)
    }
  }

  async revoke(email: string, course: string): Promise<void> {
    await this.revokeCourseAccess.execute({ userId: await this.userIdByEmail(email), course })
  }

  private async userIdByEmail(email: string): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: `Nenhuma conta com o e-mail ${email}.` })
    return user.id
  }

  private async courseName(course: string): Promise<string> {
    const opening = await this.prisma.opening.findFirst({ where: courseWhere(course), select: { name: true, family: true } })
    if (!opening) return course
    return opening.family ? familyNameOf(opening.name) : opening.name
  }
}
