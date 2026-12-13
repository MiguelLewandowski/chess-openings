import { Controller, Get, Param, Request, UseGuards } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiParam, ApiResponse, ApiBearerAuth } from '@nestjs/swagger'
import { LessonService } from './lesson.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

interface AuthenticatedRequest extends Request {
  user: { userId: string; role: string }
}

@ApiTags('lessons')
@Controller('lessons')
export class LessonController {
  constructor(private readonly lessonService: LessonService) {}

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get lesson by id', description: 'Returns lesson detail including exercises and move tree.' })
  @ApiParam({ name: 'id', description: 'Lesson CUID identifier' })
  @ApiResponse({ status: 200, description: 'Lesson with exercises and moves.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'COURSE_LOCKED: a paid lesson past the free sample, for a student without the course.' })
  @ApiResponse({ status: 404, description: 'Lesson not found.' })
  findOne(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.lessonService.findById(id, req.user)
  }
}
