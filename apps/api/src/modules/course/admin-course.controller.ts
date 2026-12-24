import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../auth/roles.guard'
import { Roles } from '../auth/roles.decorator'
import { CourseReportService } from './course-report.service'
import { CourseService } from './course.service'
import { CourseMonthDto, CoursePgnDto, MonthQueryDto } from './dto/course-report.dto'
import { CourseOfferDto } from '../opening/dto/opening-response.dto'
import { AdminCourseDto, CourseContentDto, CourseDraftStateDto, CourseStatusDto, EditOfferDto, LessonVideoDto } from './dto/course.dto'

@ApiTags('admin: courses')
@ApiBearerAuth()
@ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
@Controller('admin/courses')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCourseController {
  constructor(
    private readonly courses: CourseService,
    private readonly reports: CourseReportService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List every course, drafts included (ADMIN only)' })
  @ApiResponse({ status: 200, type: [AdminCourseDto] })
  list() {
    return this.courses.list()
  }

  @Patch(':course/status')
  @ApiOperation({
    summary: 'Publish a course or take it back to draft (ADMIN only)',
    description: 'Publishing ends the accesses given by the secret link. Whoever bought the course keeps it in both directions.',
  })
  @ApiParam({ name: 'course', description: 'Family slug, or the slug of an opening without paths.' })
  @ApiResponse({ status: 200, type: CourseDraftStateDto })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  setStatus(@Param('course') course: string, @Body() dto: CourseStatusDto) {
    return this.courses.setStatus(course, dto.status)
  }

  @Get(':course/offer')
  @ApiOperation({ summary: 'The author, the sale and the videos of a course, to edit (ADMIN only)' })
  @ApiResponse({ status: 200, type: CourseContentDto })
  offer(@Param('course') course: string) {
    return this.courses.content(course)
  }

  @Put(':course/offer')
  @ApiOperation({ summary: 'Set the author and where the course is sold (ADMIN only)', description: 'Replaces all of it: a field left out is cleared.' })
  @ApiResponse({ status: 200, type: CourseOfferDto })
  @ApiResponse({ status: 400, description: 'OFFER_INCOMPLETE: something that would not show (a price without an address).' })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  editOffer(@Param('course') course: string, @Body() dto: EditOfferDto) {
    return this.courses.editOffer(course, dto)
  }

  @Put('lessons/:lessonId/video')
  @HttpCode(204)
  @ApiOperation({ summary: "Set the author's video of a lesson (ADMIN only)" })
  @ApiResponse({ status: 204 })
  setVideo(@Param('lessonId') lessonId: string, @Body() dto: LessonVideoDto) {
    return this.courses.setVideo(lessonId, dto.videoUrl)
  }

  @Get(':course/report')
  @ApiOperation({ summary: 'The month of a course, for its author (ADMIN only)', description: 'Only how many, never who. Groups under five people come as null.' })
  @ApiResponse({ status: 200, type: CourseMonthDto })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  report(@Param('course') course: string, @Query() { month }: MonthQueryDto) {
    return this.reports.month(course, month)
  }

  @Get('pgn/:slug')
  @ApiOperation({ summary: 'A course as a PGN that imports back the same (ADMIN only)' })
  @ApiParam({ name: 'slug', description: 'The opening: a course with paths has one file for each.' })
  @ApiResponse({ status: 200, type: CoursePgnDto })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  pgn(@Param('slug') slug: string) {
    return this.reports.pgn(slug)
  }

  @Post(':course/preview-link')
  @HttpCode(200)
  @ApiOperation({ summary: 'Change the secret of the preview link; the old link stops working (ADMIN only)' })
  @ApiResponse({ status: 200, type: CourseDraftStateDto })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  renewLink(@Param('course') course: string) {
    return this.courses.renewLink(course)
  }
}
