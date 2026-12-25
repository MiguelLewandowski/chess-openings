import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Roles } from '../auth/roles.decorator'
import { RolesGuard } from '../auth/roles.guard'
import { CourseQuestionsService } from './course-questions.service'
import { AssistantMonthQueryDto, AssistantSettingsDto, CourseQuestionsDto } from './dto/admin-assistant.dto'

@ApiTags('admin: courses')
@ApiBearerAuth()
@ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
@ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
@Controller('admin/courses/:course/assistant')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminAssistantController {
  constructor(private readonly questions: CourseQuestionsService) {}

  @Get()
  @ApiOperation({ summary: 'What the students asked in a month, and whether the course assistant is on (ADMIN only)', description: 'Only the questions, never who.' })
  @ApiResponse({ status: 200, type: CourseQuestionsDto })
  month(@Param('course') course: string, @Query() { month }: AssistantMonthQueryDto) {
    return this.questions.month(course, month)
  }

  @Put()
  @ApiOperation({ summary: 'Turn the course assistant on or off and set its monthly ceiling (ADMIN only)' })
  @ApiResponse({ status: 200, type: CourseQuestionsDto, description: 'The month of now.' })
  setSettings(@Param('course') course: string, @Body() dto: AssistantSettingsDto) {
    return this.questions.setSettings(course, dto)
  }
}
