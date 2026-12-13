import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../auth/roles.guard'
import { Roles } from '../auth/roles.decorator'
import { AccessService } from './access.service'
import {
  AccessCodeDto,
  CourseAccessGrantDto,
  CourseAccessModeDto,
  GenerateAccessCodesDto,
  ListAccessCodesQueryDto,
} from './dto/access.dto'

interface AuthenticatedRequest extends Request {
  user: { userId: string }
}

@ApiTags('admin: course access')
@ApiBearerAuth()
@ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminAccessController {
  constructor(private readonly accessService: AccessService) {}

  @Post('access-codes')
  @ApiOperation({ summary: 'Generate a batch of access codes for a course (ADMIN only)' })
  @ApiResponse({ status: 201, description: 'The new codes.' })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  generate(@Body() dto: GenerateAccessCodesDto, @Request() req: AuthenticatedRequest) {
    return this.accessService.generate(req.user.userId, dto)
  }

  @Get('access-codes')
  @ApiOperation({ summary: 'List the codes of a course and who redeemed them (ADMIN only)' })
  @ApiResponse({ status: 200, type: [AccessCodeDto] })
  list(@Query() query: ListAccessCodesQueryDto) {
    return this.accessService.listCodes(query.course)
  }

  @Patch('courses/:course/access')
  @ApiOperation({ summary: 'Make a course free or paid, and set its free sample (ADMIN only)' })
  @ApiParam({ name: 'course', description: 'Family slug, or the slug of an opening without paths.' })
  @ApiResponse({ status: 404, description: 'COURSE_NOT_FOUND.' })
  setMode(@Param('course') course: string, @Body() dto: CourseAccessModeDto) {
    return this.accessService.setMode(course, dto)
  }

  @Put('course-access')
  @HttpCode(200)
  @ApiOperation({ summary: 'Give a course to an account by e-mail (ADMIN only)' })
  @ApiResponse({ status: 404, description: 'USER_NOT_FOUND or COURSE_NOT_FOUND.' })
  async grant(@Body() dto: CourseAccessGrantDto) {
    await this.accessService.grant(dto.email, dto.course)
    return { email: dto.email, course: dto.course }
  }

  @Delete('course-access')
  @HttpCode(204)
  @ApiOperation({ summary: 'Take a course away from an account (ADMIN only)' })
  revoke(@Query() query: CourseAccessGrantDto) {
    return this.accessService.revoke(query.email, query.course)
  }
}
