import { Controller, Get, Request, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { TrailService } from './trail.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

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
      'The five phases and their steps, each marked done or not from data already stored (lessons done, puzzles of a theme solved, safety answers, games against the bots, own-mistake cards), and the next step to take. Nothing is locked.',
  })
  @ApiResponse({ status: 200, description: 'The trail with the student progress.' })
  progress(@Request() req: AuthenticatedRequest) {
    return this.trailService.progress(req.user.userId)
  }
}
