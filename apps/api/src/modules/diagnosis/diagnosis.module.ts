import { Module } from '@nestjs/common'
import { DiagnosisController } from './diagnosis.controller'
import { DiagnosisService } from './diagnosis.service'
import { LichessGamesSource } from '../../infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../../infrastructure/services/chesscom-games.source'

@Module({
  controllers: [DiagnosisController],
  providers: [DiagnosisService, LichessGamesSource, ChessComGamesSource],
})
export class DiagnosisModule {}
