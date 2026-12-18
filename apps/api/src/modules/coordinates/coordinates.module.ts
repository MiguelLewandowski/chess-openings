import { Module } from '@nestjs/common'
import { CoordinatesController } from './coordinates.controller'
import { CoordinatesService } from './coordinates.service'
import { ProgressModule } from '../progress/progress.module'

@Module({
  imports: [ProgressModule],
  controllers: [CoordinatesController],
  providers: [CoordinatesService],
})
export class CoordinatesModule {}
