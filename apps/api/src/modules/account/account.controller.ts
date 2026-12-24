import { Body, Controller, Get, HttpCode, HttpStatus, Post, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { AccountService } from './account.service'
import { DeleteAccountDto } from './dto/delete-account.dto'

interface AuthenticatedRequest extends Request {
  user: { userId: string }
}

@ApiTags('account')
@ApiBearerAuth()
@Controller('account')
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(private readonly account: AccountService) {}

  // Reads every row the student has: a handful a minute is plenty.
  @Get('data')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Everything stored about the signed-in student, as JSON' })
  @ApiResponse({ status: 200, description: 'The account and all its study.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  data(@Request() req: AuthenticatedRequest) {
    return this.account.data(req.user.userId)
  }

  // It checks a password, so it is as tight as the login.
  @Post('delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Delete the signed-in account and all its study, for good' })
  @ApiResponse({ status: 204, description: 'Deleted; every session of the account stops working.' })
  @ApiResponse({ status: 403, description: 'WRONG_PASSWORD, or none sent by an account that has one.' })
  @ApiResponse({ status: 409, description: "ACCOUNT_NOT_DELETABLE: an administrator's or teacher's account." })
  delete(@Body() dto: DeleteAccountDto, @Request() req: AuthenticatedRequest) {
    return this.account.delete(req.user.userId, dto.password ?? null)
  }
}
