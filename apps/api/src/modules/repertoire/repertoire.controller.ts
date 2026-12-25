import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard'
import { KeepMoveDto, RatingBandDto, RepertoireAttemptDto, RepertoireClimbQueryDto, RepertoireGamesQueryDto, RepertoireQueryDto } from './dto/repertoire.dto'
import { RepertoireService } from './repertoire.service'

interface AuthenticatedRequest extends Request {
  user: { userId: string }
}

@ApiTags('repertoire')
@Controller('repertoire')
@ApiBearerAuth()
export class RepertoireController {
  constructor(private readonly repertoire: RepertoireService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'How far the repertoire goes and what to answer next',
    description:
      'For each side: the part of the games in which each of the first moves has an answer, and the position worth an answer next, with up to three moves for it. Login optional: without it, the repertoire of who has nothing yet.',
  })
  @ApiResponse({ status: 200, description: 'The page.' })
  page(@Query() query: RepertoireQueryDto, @Request() req: { user: { userId: string } | null }) {
    return this.repertoire.page({ ...query, userId: req.user?.userId })
  }

  @Patch('band')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Say against whom to measure the repertoire' })
  @ApiResponse({ status: 200, description: 'The band, kept.' })
  setBand(@Body() { band, source }: RatingBandDto, @Request() req: AuthenticatedRequest) {
    return this.repertoire.setBand(req.user.userId, band, source)
  }

  // As the diagnosis: each call downloads games, and the platforms' limits are shared by everybody.
  @Get('games')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: "What a player's public games say about their repertoire",
    description: 'The rating of their last games, with the band it falls in, and the moves they repeat where they have no answer yet. Only proposed: nothing is stored. Login optional.',
  })
  @ApiResponse({ status: 200, description: 'What was read. No rating when there are too few games.' })
  @ApiResponse({ status: 404, description: 'No such player on the platform.' })
  @ApiResponse({ status: 503, description: 'The platform is rate limiting or did not answer.' })
  games(@Query() { platform, username }: RepertoireGamesQueryDto, @Request() req: { user: { userId: string } | null }) {
    return this.repertoire.games(platform, username, req.user?.userId)
  }

  @Get('climb')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'What became common since another band', description: "The positions with no answer yet that are common in the student's band and were not in the one before, with how often each band meets them." })
  @ApiResponse({ status: 200, description: 'The positions, the most common first; none when the student did not move up.' })
  climb(@Query() { from }: RepertoireClimbQueryDto, @Request() req: AuthenticatedRequest) {
    return this.repertoire.climb(req.user.userId, from)
  }

  @Post('moves')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Choose what to play in a position from now on',
    description: 'One move per side and position: the same move again changes nothing, another one takes its place. It enters the practice tomorrow.',
  })
  @ApiResponse({ status: 200, description: 'The move, kept.' })
  @ApiResponse({ status: 400, description: 'The line is not a game, or this side is not to move there.' })
  keep(@Body() dto: KeepMoveDto, @Request() req: AuthenticatedRequest) {
    return this.repertoire.keep(req.user.userId, dto)
  }

  @Get('next')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Next chosen move due for practice', description: 'Marked as served; null when none is due. A move a course teaches now is asked by its lesson, not here.' })
  next(@Request() req: AuthenticatedRequest) {
    return this.repertoire.next(req.user.userId)
  }

  @Post('moves/:moveId/attempts')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Practise a chosen move',
    description: "Schedules it again by SM-2 and pays XP like a puzzle when it was due, under the puzzles' daily cap. Idempotent by attemptId.",
  })
  @ApiParam({ name: 'moveId', description: 'The card id.' })
  @ApiResponse({ status: 400, description: 'The move was not served, or the answer came too fast.' })
  @ApiResponse({ status: 404, description: 'Unknown move.' })
  @ApiResponse({ status: 409, description: 'The attemptId was used for another move.' })
  attempt(@Param('moveId') moveId: string, @Body() { attemptId, ...run }: RepertoireAttemptDto, @Request() req: AuthenticatedRequest) {
    return this.repertoire.attempt(req.user.userId, moveId, run, attemptId)
  }
}
