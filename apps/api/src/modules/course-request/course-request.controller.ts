import { Body, Controller, Get, Post, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../auth/roles.guard'
import { Roles } from '../auth/roles.decorator'
import { trackerFor } from '../../common/client-ip-throttler.guard'
import { getClientIpSecret } from '../../common/env'
import { CourseRequestService } from './course-request.service'
import { CourseRequestRankingDto, CourseRequestResultDto, CreateCourseRequestDto } from './dto/course-request.dto'

interface MaybeAuthenticatedRequest {
  user: { userId: string } | null
  ip?: string
  headers: Record<string, string | string[] | undefined>
}

@ApiTags('course requests')
@Controller('course-requests')
export class CourseRequestController {
  constructor(private readonly courseRequests: CourseRequestService) {}

  // A vote, not a purchase: anyone can cast it, but 10 a minute per visitor is more than a
  // person clicking through a diagnosis needs.
  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({
    summary: '"I want this course": ask for a course the catalog does not have yet',
    description:
      'Anonymous or signed in (then the account is kept, to tell the player when the course is out). Counted once per person, opening family and color a day.',
  })
  @ApiResponse({ status: 201, type: CourseRequestResultDto })
  @ApiResponse({ status: 400, description: 'Invalid family, color, platform or language.' })
  @ApiResponse({ status: 429, description: 'Too many requests from this visitor.' })
  create(@Body() dto: CreateCourseRequestDto, @Request() req: MaybeAuthenticatedRequest): Promise<CourseRequestResultDto> {
    return this.courseRequests.request(dto, req.user?.userId ?? null, trackerFor(req, getClientIpSecret()))
  }
}

@ApiTags('admin: course requests')
@ApiBearerAuth()
@Controller('admin/course-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCourseRequestController {
  constructor(private readonly courseRequests: CourseRequestService) {}

  @Get()
  @ApiOperation({ summary: 'Ranking of the requested courses, by opening family and color (ADMIN only)' })
  @ApiResponse({ status: 200, type: [CourseRequestRankingDto] })
  @ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
  ranking() {
    return this.courseRequests.ranking()
  }
}
