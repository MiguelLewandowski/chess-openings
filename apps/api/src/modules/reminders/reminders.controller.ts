import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { ReminderPreferenceDto, ReminderStateDto, ReminderTokenDto } from './dto/reminder.dto'
import { RemindersService } from './reminders.service'

interface AuthenticatedRequest extends Request {
  user: { userId: string }
}

@ApiTags('reminders')
@Controller('reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  // No login: the signed token in the link is the proof, and it can only turn the reminders off
  // (back on is from the profile). Also where the web forwards the mail client's one-click
  // unsubscribe (RFC 8058). Idempotent and guarded by the signature, so the limit is loose: a
  // mail client retrying must not be refused.
  @Post('unsubscribe')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Turn the study reminder e-mail off with the link from the e-mail' })
  @ApiResponse({ status: 204, description: 'Reminders off.' })
  @ApiResponse({ status: 400, description: 'Invalid link.' })
  unsubscribe(@Body() dto: ReminderTokenDto) {
    return this.reminders.unsubscribeByToken(dto.token)
  }

  @Get('preference')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Whether the signed-in student gets the study reminder e-mail' })
  @ApiResponse({ status: 200, type: ReminderStateDto })
  getPreference(@Request() req: AuthenticatedRequest) {
    return this.reminders.getPreference(req.user.userId)
  }

  @Put('preference')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Turn the study reminder e-mail on or off, from the profile or the question after a lesson' })
  @ApiResponse({ status: 200, type: ReminderStateDto })
  setPreference(@Body() dto: ReminderPreferenceDto, @Request() req: AuthenticatedRequest) {
    return this.reminders.setPreference(req.user.userId, dto.enabled)
  }
}
