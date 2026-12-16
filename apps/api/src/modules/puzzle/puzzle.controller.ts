import { Body, Controller, Get, HttpCode, Param, Post, Query, Request, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'
import { PuzzleService } from './puzzle.service'
import { NextPuzzleQueryDto, PuzzleAttemptDto, PuzzleRushDto } from './dto/puzzle.dto'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('puzzles')
@Controller('puzzles')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PuzzleController {
  constructor(private readonly puzzleService: PuzzleService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Puzzle training at a glance', description: 'Puzzle rating, counts, rush best, weak and strong themes (Lichess dashboard rule) and the studied openings that have puzzles.' })
  @ApiResponse({ status: 200, description: 'Overview.' })
  overview(@Request() req: AuthenticatedRequest) {
    return this.puzzleService.overview(req.user.userId)
  }

  @Get('next')
  @ApiOperation({ summary: 'Next puzzle', description: 'A puzzle not played yet, near the rating the student solves ~82% of the time; widens the band when it is empty.' })
  @ApiResponse({ status: 200, description: 'The puzzle (null when none is left) and the student rating.' })
  @ApiResponse({ status: 400, description: 'Unknown theme.' })
  next(@Query() query: NextPuzzleQueryDto, @Request() req: AuthenticatedRequest) {
    return this.puzzleService.next(req.user.userId, { source: query.source ?? 'adaptive', theme: query.theme })
  }

  @Get('daily')
  @ApiOperation({ summary: 'Puzzle of the day', description: 'The same puzzle for everyone during a Brasília day, with the student first answer to it.' })
  @ApiResponse({ status: 200, description: 'The puzzle of the day, or null with an empty database.' })
  daily(@Request() req: AuthenticatedRequest) {
    return this.puzzleService.daily(req.user.userId)
  }

  @Get('rush')
  @ApiOperation({ summary: 'Start a quick run', description: 'Puzzles climbing from below the student rating, for a 3-minute run.' })
  @ApiResponse({ status: 200, description: 'The puzzles and the best score.' })
  rush(@Request() req: AuthenticatedRequest) {
    return this.puzzleService.rush(req.user.userId)
  }

  @Post('rush')
  @HttpCode(200)
  // A run lasts 3 minutes: more than a few a minute is a script.
  @Throttle({ default: { ttl: 60_000, limit: 6 } })
  @ApiOperation({ summary: 'Finish a quick run', description: 'Pays a small capped XP, keeps the best score; never moves the rating.' })
  @ApiResponse({ status: 200, description: 'Outcome of the run.' })
  @ApiResponse({ status: 400, description: 'Impossible score.' })
  finishRush(@Body() dto: PuzzleRushDto, @Request() req: AuthenticatedRequest) {
    return this.puzzleService.finishRush(req.user.userId, dto.score, dto.attemptId)
  }

  @Post(':puzzleId/attempts')
  @HttpCode(200)
  @ApiOperation({ summary: 'Answer a puzzle', description: 'Rates the first try at a puzzle, pays XP for one that was a real question, counts the day in the streak. Idempotent by attemptId.' })
  @ApiParam({ name: 'puzzleId', description: 'Puzzle id (not the Lichess id).' })
  @ApiResponse({ status: 200, description: 'Outcome.' })
  @ApiResponse({ status: 404, description: 'Unknown puzzle.' })
  @ApiResponse({ status: 409, description: 'The attemptId was used for another puzzle.' })
  attempt(@Param('puzzleId') puzzleId: string, @Body() dto: PuzzleAttemptDto, @Request() req: AuthenticatedRequest) {
    const { attemptId, source, ...run } = dto
    return this.puzzleService.attempt(req.user.userId, puzzleId, run, attemptId, source ?? 'adaptive')
  }
}
