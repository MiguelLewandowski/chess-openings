import { Body, Controller, Get, HttpCode, Param, Post, Query, Request, Res, UseGuards } from '@nestjs/common'
import type { Response } from 'express'
import { Throttle } from '@nestjs/throttler'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger'
import { MistakesService } from './mistakes.service'
import { GameMistakeAttemptDto, MistakeGamesQueryDto, SaveGameMistakesDto } from './dto/mistakes.dto'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('mistakes')
@Controller('mistakes')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MistakesController {
  constructor(private readonly mistakesService: MistakesService) {}

  // Each call downloads the player's recent games from a platform whose limits every user of the
  // app shares (the same rule as the diagnosis).
  @Get('games')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Recent games to look for mistakes in',
    description: 'The last 20 rated blitz, rapid and classical games of a public Lichess or Chess.com player, whole, with the Lichess analysis when the game has one. Nothing is stored.',
  })
  @ApiResponse({ status: 200, description: 'The games.' })
  @ApiResponse({ status: 404, description: 'No such player on the platform.' })
  @ApiResponse({ status: 503, description: 'The platform did not answer, its queue here is full or its per-minute ceiling was reached; retryAfterSeconds says when to try again.' })
  games(@Query() query: MistakeGamesQueryDto, @Res({ passthrough: true }) res: Response) {
    // The browser left before the answer (closed the page): a request still queued is not sent.
    let gaveUp = false
    res.on('close', () => {
      if (!res.writableEnded) gaveUp = true
    })
    return this.mistakesService.games(query.platform, query.username, () => gaveUp)
  }

  @Post()
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Keep the mistakes found as cards',
    description:
      'The browser reports the plies where the player lost a lot and the better move. The server reads the game from the platform again, replays it to the position, checks the move is the player\'s and the better move is legal, and stores only the position, both moves, the kind and the game link.',
  })
  @ApiResponse({ status: 200, description: 'How many cards were new and how many were refused.' })
  save(@Body() dto: SaveGameMistakesDto, @Request() req: AuthenticatedRequest) {
    const found = dto.found.map((f) => ({ gameId: f.gameId, ply: f.ply, bestMove: f.bestMove, kind: f.kind, piece: f.piece ?? null }))
    return this.mistakesService.save(req.user.userId, dto.platform, dto.username, found)
  }

  @Get('overview')
  @ApiOperation({ summary: 'The student\'s mistake cards at a glance', description: 'How many, how many are due and the count per kind of mistake.' })
  overview(@Request() req: AuthenticatedRequest) {
    return this.mistakesService.overview(req.user.userId)
  }

  @Get('next')
  @ApiOperation({ summary: 'Next due card', description: 'The card due the longest, marked as served; null when none is due.' })
  next(@Request() req: AuthenticatedRequest) {
    return this.mistakesService.next(req.user.userId)
  }

  @Post(':mistakeId/attempts')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Answer a card',
    description: 'Schedules the card again by SM-2 and pays XP like a puzzle when it was due, under the puzzles\' daily cap. Idempotent by attemptId.',
  })
  @ApiParam({ name: 'mistakeId', description: 'The card id.' })
  @ApiResponse({ status: 400, description: 'The card was not served, or the answer came too fast.' })
  @ApiResponse({ status: 404, description: 'Unknown card.' })
  @ApiResponse({ status: 409, description: 'The attemptId was used for another card.' })
  attempt(@Param('mistakeId') mistakeId: string, @Body() dto: GameMistakeAttemptDto, @Request() req: AuthenticatedRequest) {
    const { attemptId, ...run } = dto
    return this.mistakesService.attempt(req.user.userId, mistakeId, run, attemptId)
  }
}
