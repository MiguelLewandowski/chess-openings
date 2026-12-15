import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { JwtStrategy } from './jwt.strategy'
import { JwtAuthGuard } from './jwt-auth.guard'
import { getSessionSecret } from '../../common/env'
import { PrismaGuestAccountRepository } from '../../infrastructure/repositories/prisma-guest-account.repository'
import { PrismaPasswordResetRepository } from '../../infrastructure/repositories/prisma-password-reset.repository'
import { BcryptPasswordHasher } from '../../infrastructure/services/bcrypt-password-hasher'
import { SecretTokensService } from '../../infrastructure/services/secret-tokens.service'
import { mailerProvider } from '../../infrastructure/services/mailer'
import { MetricsModule } from '../metrics/metrics.module'

@Module({
  imports: [
    PassportModule,
    MetricsModule,
    JwtModule.registerAsync({
      // Async so the secret is read when the module initializes, not when this file is
      // imported — otherwise a missing variable would throw during module resolution and
      // hide the real error behind a Nest bootstrap trace.
      useFactory: () => ({
        secret: getSessionSecret(),
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    JwtAuthGuard,
    PrismaGuestAccountRepository,
    PrismaPasswordResetRepository,
    BcryptPasswordHasher,
    SecretTokensService,
    mailerProvider,
  ],
  exports: [JwtAuthGuard, JwtModule, PassportModule],
})
export class AuthModule {}
