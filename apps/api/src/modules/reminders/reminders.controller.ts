import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { ReminderPreferenceDto, ReminderTokenDto } from './dto/reminder.dto'
import { RemindersService } from './reminders.service'

interface AuthenticatedRequest extends Request {
  user: { userId: string }
}

@ApiTags('reminders')
@Controller('reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  // No login: the signed token in the link is the proof. Also what the web forwards the mail
  // client's one-click unsubscribe (RFC 8058) to.
  @Post('unsubscribe')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Turn the study reminder e-mail off with the link from the e-mail' })
  @ApiResponse({ status: 204, description: 'Reminders off.' })
  @ApiResponse({ status: 400, description: 'Invalid link.' })
  unsubscribe(@Body() dto: ReminderTokenDto) {
    return this.reminders.changeByToken(dto.token, false)
  }

  @Post('resubscribe')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Turn the study reminder e-mail back on, from the unsubscribe page' })
  @ApiResponse({ status: 204, description: 'Reminders on.' })
  @ApiResponse({ status: 400, description: 'Invalid link.' })
  resubscribe(@Body() dto: ReminderTokenDto) {
    return this.reminders.changeByToken(dto.token, true)
  }

  @Get('preference')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Whether the signed-in student gets the study reminder e-mail' })
  @ApiResponse({ status: 200, type: ReminderPreferenceDto })
  getPreference(@Request() req: AuthenticatedRequest) {
    return this.reminders.getPreference(req.user.userId)
  }

  @Put('preference')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Turn the study reminder e-mail on or off from the profile' })
  @ApiResponse({ status: 200, type: ReminderPreferenceDto })
  setPreference(@Body() dto: ReminderPreferenceDto, @Request() req: AuthenticatedRequest) {
    return this.reminders.setPreference(req.user.userId, dto.enabled)
  }
}
