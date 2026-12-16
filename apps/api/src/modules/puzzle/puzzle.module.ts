import { Module } from '@nestjs/common'
import { PuzzleController } from './puzzle.controller'
import { PuzzleService } from './puzzle.service'
import { ProgressModule } from '../progress/progress.module'

@Module({
  imports: [ProgressModule],
  controllers: [PuzzleController],
  providers: [PuzzleService],
})
export class PuzzleModule {}
