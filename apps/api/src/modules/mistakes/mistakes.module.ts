import { Module } from '@nestjs/common'
import { MistakesController } from './mistakes.controller'
import { MistakesService } from './mistakes.service'
import { ProgressModule } from '../progress/progress.module'
import { GameSourcesModule } from '../../infrastructure/game-sources.module'
import { ChessGamePositions } from '../../infrastructure/services/chess-game-positions.service'
import { PrismaGameMistakeRepository } from '../../infrastructure/repositories/prisma-game-mistake.repository'
import { PrismaRepertoireReviewRepository } from '../../infrastructure/repositories/prisma-repertoire-review.repository'

@Module({
  imports: [ProgressModule, GameSourcesModule],
  controllers: [MistakesController],
  providers: [MistakesService, ChessGamePositions, PrismaGameMistakeRepository, PrismaRepertoireReviewRepository],
})
export class MistakesModule {}
