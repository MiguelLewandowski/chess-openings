import { Body, Controller, Get, HttpCode, Param, Post, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { trackerFor, type TrackedRequest } from '../../common/client-ip-throttler.guard'
import { getClientIpSecret } from '../../common/env'
import { WebServerGuard } from '../../common/web-server.guard'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { Roles } from '../auth/roles.decorator'
import { RolesGuard } from '../auth/roles.guard'
import { AppErrorService } from './app-error.service'
import { AppErrorListDto, ReportFailureDto } from './dto/app-error.dto'
import { ErrorInbox } from './error-inbox'

@ApiTags('errors')
@Controller('errors')
export class AppErrorController {
  constructor(private readonly inbox: ErrorInbox) {}

  // Per visitor: a loop in one browser does not become a loop here.
  @Post()
  @HttpCode(204)
  @UseGuards(WebServerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Report something that broke in the web (web server only)', description: 'Answers before writing. Noise is thrown away and what is kept is cleaned.' })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Not our web server.' })
  report(@Body() dto: ReportFailureDto, @Request() req: TrackedRequest): void {
    this.inbox.report({ ...dto, version: dto.version ?? null, who: trackerFor(req, getClientIpSecret()) })
  }
}

@ApiTags('admin: errors')
@ApiBearerAuth()
@ApiResponse({ status: 403, description: 'Forbidden — ADMIN role required.' })
@Controller('admin/errors')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminAppErrorController {
  constructor(private readonly errors: AppErrorService) {}

  @Get()
  @ApiOperation({ summary: 'What broke in the last 7 days and is not solved (ADMIN only)' })
  @ApiResponse({ status: 200, type: AppErrorListDto })
  list() {
    return this.errors.list()
  }

  @Post(':id/solve')
  @HttpCode(204)
  @ApiOperation({ summary: 'Mark an error as solved; it opens again if it happens again (ADMIN only)' })
  @ApiResponse({ status: 404, description: 'No such error.' })
  solve(@Param('id') id: string) {
    return this.errors.solve(id)
  }
}
