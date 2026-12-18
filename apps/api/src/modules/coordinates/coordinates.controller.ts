import { Body, Controller, Get, HttpCode, Post, Request, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { CoordinatesService } from './coordinates.service'
import { CoordinateRoundDto } from './dto/coordinate-round.dto'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('coordinates')
@Controller('coordinates')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CoordinatesController {
  constructor(private readonly coordinatesService: CoordinatesService) {}

  @Get('overview')
  @ApiOperation({ summary: 'The coordinate drill at a glance', description: 'How many rounds the student finished and the last few scores.' })
  overview(@Request() req: AuthenticatedRequest) {
    return this.coordinatesService.overview(req.user.userId)
  }

  @Post('rounds')
  @HttpCode(200)
  // A round takes at least half a minute to play.
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({
    summary: 'Finish a coordinate round',
    description:
      'The warmup of the beginner trail (5 squares, retried until right, never failed) or the full drill (10 questions, one try each). The domain grades every answer again, pays a small XP under the drill\'s own daily cap and counts the study day. Idempotent by roundId.',
  })
  @ApiResponse({ status: 200, description: 'The score of the round and the XP paid.' })
  @ApiResponse({ status: 400, description: 'A round the app could not have played (size, order, names off the board).' })
  finish(@Body() dto: CoordinateRoundDto, @Request() req: AuthenticatedRequest) {
    const { roundId, ...round } = dto
    return this.coordinatesService.finish(req.user.userId, roundId, round)
  }
}
