import { Module } from '@nestjs/common'
import { DiagnosisController } from './diagnosis.controller'
import { DiagnosisService } from './diagnosis.service'
import { GameSourcesModule } from '../../infrastructure/game-sources.module'

@Module({
  imports: [GameSourcesModule],
  controllers: [DiagnosisController],
  providers: [DiagnosisService],
})
export class DiagnosisModule {}
