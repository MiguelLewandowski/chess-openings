import { Body, Controller, Get, HttpCode, Post, Query, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../auth/roles.guard'
import { Roles } from '../auth/roles.decorator'
import { trackerFor } from '../../common/client-ip-throttler.guard'
import { getClientIpSecret } from '../../common/env'
import { CourseLadderService } from './course-ladder.service'
import { MetricsService } from './metrics.service'
import { MetricsQueryDto, RecordEventDto } from './dto/metrics.dto'

interface MaybeAuthenticatedRequest {
  user: { userId: string } | null
  ip?: string
  headers: Record<string, string | string[] | undefined>
}

@ApiTags('events')
@Controller('events')
export class EventsController {
  constructor(private readonly metrics: MetricsService) {}

  // One visit per page load, one per course page or lesson opened, a touch in Buy: 20 a minute is plenty for a person.
  @Post()
  @HttpCode(204)
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Record a visit, a finished demonstration, a diagnosis, a course page, a touch in Buy, a lesson start or a finished day, for the owner numbers',
    description: 'All but the last two are counted once a day per visitor, as a hash with a salt of the day (no IP kept). An unknown course or place is not recorded and is no error. A lesson start and a finished day need a session.',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 400, description: 'Unknown type, or an event that needs a session or a lesson without it.' })
  @ApiResponse({ status: 429, description: 'Too many requests from this visitor.' })
  async record(@Body() dto: RecordEventDto, @Request() req: MaybeAuthenticatedRequest): Promise<void> {
    await this.metrics.record({
      type: dto.type,
      userId: req.user?.userId ?? null,
      lessonId: dto.lessonId ?? null,
      ip: dto.type === 'lesson_start' ? null : trackerFor(req, getClientIpSecret()),
      userAgent: dto.userAgent ?? null,
      source: dto.source ?? null,
      course: dto.course ?? null,
      place: dto.place ?? null,
    })
  }
}

@ApiTags('admin: metrics')
@ApiBearerAuth()
@Controller('admin/metrics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminMetricsController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly ladders: CourseLadderService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Funnel, retention and usage numbers of the last 7, 30 or 90 days (ADMIN only)' })
  @ApiResponse({ status: 200, description: 'ProductMetrics read-model.' })
  @ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
  read(@Query() query: MetricsQueryDto) {
    return this.metrics.read(query.days ?? 30)
  }

  @Get('courses')
  @ApiOperation({ summary: 'From the course page to the first paid lesson, for each course on sale (ADMIN only)' })
  @ApiResponse({ status: 200, description: 'CourseLadder[] read-model.' })
  @ApiResponse({ status: 403, description: 'Forbidden: ADMIN role required.' })
  courses(@Query() query: MetricsQueryDto) {
    return this.ladders.read(query.days ?? 30)
  }
}
