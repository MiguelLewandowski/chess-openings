import { Injectable } from '@nestjs/common'
import { ForgetOldData, type ForgottenData } from '@chess-openings/domain'
import { PrismaDataRetentionRepository } from '../../infrastructure/repositories/prisma-data-retention.repository'

@Injectable()
export class RetentionService {
  private readonly forgetOldData: ForgetOldData

  constructor(data: PrismaDataRetentionRepository) {
    this.forgetOldData = new ForgetOldData(data)
  }

  forget(): Promise<ForgottenData> {
    return this.forgetOldData.execute()
  }
}
