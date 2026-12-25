import { Body, Controller, HttpCode, Post, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CourseService } from './course.service'
import { CoursePreviewDto, PreviewKeyDto, PreviewNoteDto } from './dto/course.dto'

interface AuthenticatedRequest extends Request {
  user: { userId: string }
}

// POST in both: a GET would leave the secret in the access logs.
@ApiTags('course preview')
@Controller('course-previews')
@Throttle({ default: { ttl: 60_000, limit: 20 } })
export class CoursePreviewController {
  constructor(private readonly courses: CourseService) {}

  @Post('look')
  @HttpCode(200)
  @ApiOperation({ summary: 'The book a secret link opens', description: 'No login: the page of the link shows the course first. Grants nothing.' })
  @ApiResponse({ status: 200, type: CoursePreviewDto })
  @ApiResponse({ status: 404, description: 'PREVIEW_LINK_INVALID.' })
  look(@Body() dto: PreviewKeyDto) {
    return this.courses.preview(dto.key)
  }

  @Post('open')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Open a draft with its secret link', description: 'A guest may too. Lasts until the link changes or the course is published.' })
  @ApiResponse({ status: 200, description: 'The course to open.' })
  @ApiResponse({ status: 404, description: 'PREVIEW_LINK_INVALID.' })
  open(@Body() dto: PreviewKeyDto, @Request() req: AuthenticatedRequest) {
    return this.courses.openPreview(req.user.userId, dto.key)
  }

  @Post('note')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 6 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tell the house what a lesson of a draft should say', description: 'By e-mail, with the lesson and the move. Only for who opened the draft.' })
  @ApiResponse({ status: 204, description: 'Sent.' })
  @ApiResponse({ status: 404, description: 'Not a lesson of a draft this account opened.' })
  @ApiResponse({ status: 502, description: 'NOTE_NOT_SENT: the e-mail did not leave.' })
  note(@Body() dto: PreviewNoteDto, @Request() req: AuthenticatedRequest) {
    return this.courses.note(req.user.userId, dto)
  }
}
