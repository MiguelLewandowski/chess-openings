import { Body, Controller, Post, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { AccessService } from './access.service'
import { RedeemAccessCodeDto, RedeemAccessCodeResponseDto } from './dto/access.dto'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('access')
@Controller('access')
export class AccessController {
  constructor(private readonly accessService: AccessService) {}

  @Post('redeem')
  @UseGuards(JwtAuthGuard)
  // A code unlocks a paid course: a tight limit makes guessing one hopeless.
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Redeem an access code',
    description: 'Unlocks the course of the code for the student. Idempotent: redeeming a course already owned spends no use. Guests must create an account first.',
  })
  @ApiResponse({ status: 201, type: RedeemAccessCodeResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'GUEST_CANNOT_REDEEM: a guest account.' })
  @ApiResponse({ status: 404, description: 'ACCESS_CODE_INVALID.' })
  @ApiResponse({ status: 409, description: 'ACCESS_CODE_EXHAUSTED: no uses left.' })
  @ApiResponse({ status: 410, description: 'ACCESS_CODE_EXPIRED.' })
  @ApiResponse({ status: 429, description: 'Too many attempts.' })
  redeem(@Body() dto: RedeemAccessCodeDto, @Request() req: AuthenticatedRequest) {
    return this.accessService.redeem(req.user, dto.code)
  }
}
