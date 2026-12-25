import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Request, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { SparringService } from './sparring.service'
import { RecordSparringGameDto, SparringRewardDto } from './dto/sparring.dto'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('sparring')
@Controller('sparring')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SparringController {
  constructor(private readonly sparringService: SparringService) {}

  @Get('starts')
  @ApiOperation({ summary: 'Where a game can start', description: 'The end position of every lesson the student finished, by course, with the side studied.' })
  @ApiResponse({ status: 200, description: 'Courses and their lesson positions.' })
  starts(@Request() req: AuthenticatedRequest) {
    return this.sparringService.findStarts(req.user.userId)
  }

  @Get('opponent')
  @ApiOperation({ summary: 'Who to play next', description: 'The place on the ladder of opponents, from the results of the games, and who to play when the game starts elsewhere.' })
  @ApiResponse({ status: 200, description: 'The level and the ladder place: rung, start, wins to go and what comes next.' })
  opponent(@Request() req: AuthenticatedRequest) {
    return this.sparringService.nextOpponent(req.user.userId)
  }

  @Post('games')
  @HttpCode(200)
  // A game takes minutes: more than a few a minute is a script.
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Record a finished game', description: 'Replays the moves; pays XP for a full game or a mate given (never more for winning). A resend of the same gameId pays nothing.' })
  @ApiResponse({ status: 200, description: 'Reward of the game.', type: SparringRewardDto })
  @ApiResponse({ status: 400, description: 'Illegal moves or a game that has not ended.' })
  record(@Body() dto: RecordSparringGameDto, @Request() req: AuthenticatedRequest) {
    return this.sparringService.recordGame(req.user.userId, dto)
  }

  @Post('games/:gameId/review')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Finish the review of a game', description: 'Pays the review XP once per recorded game.' })
  @ApiParam({ name: 'gameId', description: 'The id the browser gave the game.' })
  @ApiResponse({ status: 200, description: 'Reward of the review.', type: SparringRewardDto })
  @ApiResponse({ status: 404, description: 'The game was never recorded.' })
  review(@Param('gameId', new ParseUUIDPipe()) gameId: string, @Request() req: AuthenticatedRequest) {
    return this.sparringService.reviewGame(req.user.userId, gameId)
  }
}
