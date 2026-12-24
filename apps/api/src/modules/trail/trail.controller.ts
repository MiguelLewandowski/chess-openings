import { Body, Controller, Get, HttpCode, Put, Query, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { TrailService } from './trail.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { TrailQueryDto } from './dto/trail-query.dto'
import { KnowsMovesDto } from './dto/knows-moves.dto'

interface AuthenticatedRequest extends Request {
  user: { userId: string; email: string; role: string }
}

@ApiTags('trail')
@Controller('trail')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class TrailController {
  constructor(private readonly trailService: TrailService) {}

  @Get()
  @ApiOperation({
    summary: 'The beginner trail ("from zero to 1000")',
    description:
      'The five phases and their steps, each marked done or not from data already stored (lessons done, puzzles of a theme solved, safety answers, games against the bots, own-mistake cards), and the next step to take. Linear: the next step is the first one not done, in order (past the rules with skip=rules). Nothing is locked.',
  })
  @ApiResponse({ status: 200, description: 'The trail with the student progress.' })
  progress(@Request() req: AuthenticatedRequest, @Query() query: TrailQueryDto) {
    return this.trailService.progress(req.user.userId, { skipRules: query.skip === 'rules' })
  }

  @Put('knows-moves')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Records that the student already knows how the pieces move',
    description: 'Asked once per account. "library": answered on the first visit, on the way to choose an opening. "trail": answered on the trail, which goes on past the rules.',
  })
  @ApiResponse({ status: 204, description: 'Recorded.' })
  answerKnowsMoves(@Request() req: AuthenticatedRequest, @Body() dto: KnowsMovesDto) {
    return this.trailService.answerKnowsMoves(req.user.userId, dto.from)
  }
}
