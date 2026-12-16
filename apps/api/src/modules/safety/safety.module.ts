import { Module } from '@nestjs/common'
import { SafetyController } from './safety.controller'
import { SafetyService } from './safety.service'
import { ProgressModule } from '../progress/progress.module'
import { ChessBoardSafety } from '../../infrastructure/services/chess-board-safety.service'

@Module({
  imports: [ProgressModule],
  controllers: [SafetyController],
  providers: [SafetyService, ChessBoardSafety],
})
export class SafetyModule {}
