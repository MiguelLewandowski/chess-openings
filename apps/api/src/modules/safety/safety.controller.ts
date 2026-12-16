import { Body, Controller, Get, HttpCode, Param, Post, Request, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'
import { SafetyService } from './safety.service'
import { SafetyAttemptDto } from './dto/safety.dto'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('safety')
@Controller('safety')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SafetyController {
  constructor(private readonly safetyService: SafetyService) {}

  @Get('overview')
  @ApiOperation({ summary: 'The safety drill at a glance', description: 'How many cards the student has and how many are due.' })
  overview(@Request() req: AuthenticatedRequest) {
    return this.safetyService.overview(req.user.userId)
  }

  @Get('next')
  // Each new card reads a batch of puzzles and works out their exchanges.
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Next safety question',
    description: 'A due card, or a new position from an easy Lichess puzzle: "what can you win", "what is in danger" or "what does the move threaten". The answer is not sent.',
  })
  @ApiResponse({ status: 200, description: 'The card (null with no puzzles) and how many are still due.' })
  next(@Request() req: AuthenticatedRequest) {
    return this.safetyService.next(req.user.userId)
  }

  @Post(':cardId/attempts')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Answer a safety card',
    description: 'The server computes the pieces in danger again (legal captures and static exchange) and compares them with the squares tapped. Schedules the card by SM-2 and pays XP like a puzzle under the puzzles\' daily cap. Idempotent by attemptId.',
  })
  @ApiParam({ name: 'cardId', description: 'The card id.' })
  @ApiResponse({ status: 200, description: 'The grade, the answer and why each piece is or is not in danger.' })
  @ApiResponse({ status: 400, description: 'The card was not served, or the answer came too fast.' })
  @ApiResponse({ status: 404, description: 'Unknown card.' })
  @ApiResponse({ status: 409, description: 'The attemptId was used for another card.' })
  attempt(@Param('cardId') cardId: string, @Body() dto: SafetyAttemptDto, @Request() req: AuthenticatedRequest) {
    return this.safetyService.attempt(req.user.userId, cardId, dto.squares, dto.attemptId)
  }
}
