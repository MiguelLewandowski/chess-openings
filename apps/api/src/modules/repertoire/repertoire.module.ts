import { Module } from '@nestjs/common'
import { GameSourcesModule } from '../../infrastructure/game-sources.module'
import { PositionTableQuery } from '../../infrastructure/position-table'
import { RepertoireQuery } from '../../infrastructure/repertoire.query'
import { PrismaRepertoireRepository } from '../../infrastructure/repositories/prisma-repertoire.repository'
import { ChessGamePositions } from '../../infrastructure/services/chess-game-positions.service'
import { ProgressModule } from '../progress/progress.module'
import { RepertoireController } from './repertoire.controller'
import { RepertoireService } from './repertoire.service'

@Module({
  imports: [ProgressModule, GameSourcesModule],
  controllers: [RepertoireController],
  providers: [RepertoireService, RepertoireQuery, PositionTableQuery, PrismaRepertoireRepository, ChessGamePositions],
})
export class RepertoireModule {}
