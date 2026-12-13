import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import { ApiExcludeEndpoint, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { SkipThrottle, Throttle } from '@nestjs/throttler'
import { WebServerGuard } from '../../common/web-server.guard'
import { DiagnosisService } from './diagnosis.service'
import { DiagnosisQueryDto } from './dto/diagnosis-query.dto'

@ApiTags('diagnosis')
@Controller('diagnosis')
export class DiagnosisController {
  constructor(private readonly diagnosisService: DiagnosisService) {}

  // Each call downloads up to hundreds of games from Lichess or Chess.com, whose limits are
  // shared by every user of the app: 5 diagnoses a minute per address.
  @Get()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Diagnose the openings of a public Lichess or Chess.com player',
    description:
      'Reads the recent public games, compares the score of each opening (by color) with the score the ratings predict (Elo), points out the costliest ones and the catalog course that covers them. No login; nothing is stored beyond a short in-memory cache.',
  })
  @ApiResponse({ status: 200, description: 'The diagnosis.' })
  @ApiResponse({ status: 400, description: 'Invalid platform, username or options.' })
  @ApiResponse({ status: 404, description: 'No such player on the platform.' })
  @ApiResponse({ status: 429, description: 'Too many diagnoses from this address.' })
  @ApiResponse({ status: 503, description: 'The platform is rate limiting or did not answer.' })
  diagnose(@Query() query: DiagnosisQueryDto) {
    return this.diagnosisService.diagnose(query)
  }

  // For our web server only (share card, link preview): the diagnosis already computed, from
  // memory. No call to the platforms, so it does not spend the visitor's limit.
  @Get('cached')
  @SkipThrottle()
  @UseGuards(WebServerGuard)
  @ApiExcludeEndpoint()
  cached(@Query() query: DiagnosisQueryDto) {
    return this.diagnosisService.cached(query)
  }

  // For our web server only: the share card of a link opened when the diagnosis is no longer in
  // memory (a deploy empties it). Computes it if needed, outside the visitors' limit but under a
  // budget of its own for every card together, so preview robots cannot hammer the platforms.
  @Get('for-card')
  @SkipThrottle()
  @UseGuards(WebServerGuard)
  @ApiExcludeEndpoint()
  forCard(@Query() query: DiagnosisQueryDto) {
    return this.diagnosisService.forCard(query)
  }
}
