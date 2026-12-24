import { Module } from '@nestjs/common'
import { PrismaAccountRepository } from '../../infrastructure/repositories/prisma-account.repository'
import { BcryptPasswordHasher } from '../../infrastructure/services/bcrypt-password-hasher'
import { AuthModule } from '../auth/auth.module'
import { AccountController } from './account.controller'
import { AccountService } from './account.service'

@Module({
  imports: [AuthModule],
  controllers: [AccountController],
  providers: [AccountService, PrismaAccountRepository, BcryptPasswordHasher],
})
export class AccountModule {}
