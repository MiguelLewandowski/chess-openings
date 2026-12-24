import { Module } from '@nestjs/common'
import { SparringController } from './sparring.controller'
import { SparringService } from './sparring.service'
import { ProgressModule } from '../progress/progress.module'
import { PrismaGameBookRepository } from '../../infrastructure/repositories/prisma-game-book.repository'
import { SparringReplayerService } from '../../infrastructure/services/sparring-replayer.service'

@Module({
  // The day summary after a game comes from the progress module, the one place that builds it.
  imports: [ProgressModule],
  controllers: [SparringController],
  providers: [SparringService, SparringReplayerService, PrismaGameBookRepository],
})
export class SparringModule {}
