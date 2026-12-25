import { Body, Controller, HttpCode, Post, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { AccessService } from './access.service'
import { AccessCodePreviewDto, RedeemAccessCodeDto, RedeemAccessCodeResponseDto } from './dto/access.dto'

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
  @ApiResponse({ status: 410, description: 'ACCESS_CODE_EXPIRED, or ACCESS_CODE_REFUNDED: the purchase was undone.' })
  @ApiResponse({ status: 429, description: 'Too many attempts.' })
  redeem(@Body() dto: RedeemAccessCodeDto, @Request() req: AuthenticatedRequest) {
    return this.accessService.redeem(req.user, dto.code)
  }

  // Public, so it is as tight as the redeem: it must not become a way to guess codes. A POST
  // keeps the code out of the access logs.
  @Post('preview')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Tell which course a code opens',
    description: 'No login: the sign-up page names the course before the account exists. Spends no use and says nothing about who used it.',
  })
  @ApiResponse({ status: 200, type: AccessCodePreviewDto })
  @ApiResponse({ status: 404, description: 'ACCESS_CODE_INVALID.' })
  @ApiResponse({ status: 429, description: 'Too many attempts.' })
  preview(@Body() dto: RedeemAccessCodeDto) {
    return this.accessService.preview(dto.code)
  }
}
