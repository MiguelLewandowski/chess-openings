import { Inject, Injectable, Logger, UnauthorizedException, ConflictException, BadRequestException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaService } from '../../infrastructure/prisma.service'
import * as bcrypt from 'bcryptjs'
import { randomUUID } from 'crypto'
import {
  ClaimGuestAccount,
  DEFAULT_LANGUAGE,
  EmailTakenError,
  GUEST_IDLE_DAYS,
  GUEST_NAME,
  InvalidResetTokenError,
  MergeGuestIntoAccount,
  PasswordTooShortError,
  RequestPasswordReset,
  ResetPassword,
  currentStreak,
  guestEmail,
  isGuestEmail,
  type IMailer,
  type Language,
} from '@chess-openings/domain'
import { PrismaGuestAccountRepository } from '../../infrastructure/repositories/prisma-guest-account.repository'
import { PrismaPasswordResetRepository } from '../../infrastructure/repositories/prisma-password-reset.repository'
import { BcryptPasswordHasher } from '../../infrastructure/services/bcrypt-password-hasher'
import { SecretTokensService } from '../../infrastructure/services/secret-tokens.service'
import { MAILER } from '../../infrastructure/services/mailer'
import { getWebOrigin } from '../../common/env'
import { MetricsService } from '../metrics/metrics.service'
import type { RegisterDto } from './dto/register.dto'
import type { LoginDto } from './dto/login.dto'
import type { AuthResponseDto, UserDto } from './dto/auth-response.dto'

// Counted from the last visit: the web trades the token for a fresh one while it is in use (see
// AuthController.renew). A guest gets longer, because there is no password to come back with; the
// cleanup deletes the guest when it is over (GUEST_IDLE_DAYS).
const ACCOUNT_SESSION = '7d'
const GUEST_SESSION = `${GUEST_IDLE_DAYS}d` as const

type UserRecord = {
  id: string
  email: string
  name: string | null
  role: string
  styleArchetype: string | null
  xp: number
  streak: number
  lastStudyDate: Date | null
  bestStreak: number
  frozenDays: string[]
  sessionVersion: number
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)
  private readonly claimGuest: ClaimGuestAccount
  private readonly mergeGuest: MergeGuestIntoAccount
  private readonly requestReset: RequestPasswordReset
  private readonly resetPasswordUseCase: ResetPassword

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    guestAccounts: PrismaGuestAccountRepository,
    passwordResets: PrismaPasswordResetRepository,
    hasher: BcryptPasswordHasher,
    secrets: SecretTokensService,
    @Inject(MAILER) mailer: IMailer,
    private readonly metrics: MetricsService,
  ) {
    this.claimGuest = new ClaimGuestAccount(guestAccounts, hasher)
    this.mergeGuest = new MergeGuestIntoAccount(guestAccounts)
    this.requestReset = new RequestPasswordReset(passwordResets, secrets, mailer)
    this.resetPasswordUseCase = new ResetPassword(passwordResets, secrets, hasher)
  }

  // `currentUserId` is whoever is signed in when the form is sent. A guest becomes the new
  // account in place, keeping everything done as a guest; anyone else gets a fresh account.
  async register(dto: RegisterDto, currentUserId?: string): Promise<AuthResponseDto> {
    if (currentUserId) {
      try {
        const { claimed } = await this.claimGuest.execute({
          guestUserId: currentUserId,
          email: dto.email,
          password: dto.password,
          name: dto.name ?? null,
        })
        if (claimed) {
          await this.recordSignup(currentUserId)
          return this.buildAuthResponse(await this.prisma.user.findUniqueOrThrow({ where: { id: currentUserId } }))
        }
      } catch (error) {
        if (error instanceof EmailTakenError) throw new ConflictException('Email already in use.')
        throw error
      }
    }

    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } })
    if (existing) throw new ConflictException('Email already in use.')

    const hashed = await bcrypt.hash(dto.password, 10)
    const user = await this.prisma.user.create({
      data: { email: dto.email, password: hashed, name: dto.name },
    })

    await this.recordSignup(user.id)
    return this.buildAuthResponse(user)
  }

  // Only feeds the owner's numbers: a failure there must never fail the sign-up.
  private async recordSignup(userId: string): Promise<void> {
    await this.metrics.record({ type: 'signup', userId }).catch((error: unknown) => {
      this.logger.warn(`Sign-up not counted: ${error instanceof Error ? error.message : String(error)}`)
    })
  }

  // Logging in while browsing as a guest folds the guest's progress into the account.
  async login(dto: LoginDto, currentUserId?: string): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } })
    if (!user?.password) throw new UnauthorizedException('Invalid credentials.')

    const valid = await bcrypt.compare(dto.password, user.password)
    if (!valid) throw new UnauthorizedException('Invalid credentials.')

    if (currentUserId) {
      await this.mergeGuest.execute({ guestUserId: currentUserId, accountUserId: user.id })
      // Read again even when nothing merged here: another tab may have merged the guest just now.
      return this.buildAuthResponse(await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
    }

    return this.buildAuthResponse(user)
  }

  // A throwaway student account for someone who wants to try the app before signing up.
  // It has no password (login refuses an account without one), so it is reachable only through the
  // token handed back here: losing the session cookie means losing the guest's progress.
  async createGuest(): Promise<AuthResponseDto> {
    const user = await this.prisma.user.create({
      data: { email: guestEmail(randomUUID()), name: GUEST_NAME, guestSeenAt: new Date() },
    })

    return this.buildAuthResponse(user)
  }

  // Signed with the version the old token came with, not the one read here: a session killed by a
  // password reset at this very moment is not reborn.
  async renew(userId: string, sessionVersion: number): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new UnauthorizedException('User not found.')
    if (isGuestEmail(user.email)) {
      const { count } = await this.prisma.user.updateMany({ where: { id: userId }, data: { guestSeenAt: new Date() } })
      if (count === 0) throw new UnauthorizedException('User not found.')
    }
    return this.buildAuthResponse({ ...user, sessionVersion })
  }

  // Answers before the e-mail goes out and the same way for every address: how long the
  // request takes must not tell whether the account exists. A failed send is only logged.
  forgotPassword(email: string, language: Language = DEFAULT_LANGUAGE): Promise<void> {
    return this.requestReset.execute({ email, language, resetUrlBase: getWebOrigin() }).catch((error: unknown) => {
      this.logger.error(`Password reset e-mail failed: ${error instanceof Error ? error.message : String(error)}`)
    })
  }

  async resetPassword(token: string, password: string): Promise<void> {
    try {
      await this.resetPasswordUseCase.execute({ token, newPassword: password })
    } catch (error) {
      if (error instanceof InvalidResetTokenError || error instanceof PasswordTooShortError) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
  }

  async findById(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new UnauthorizedException('User not found.')
    return this.toUserDto(user)
  }

  async updateProfile(userId: string, styleArchetype: string): Promise<UserDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { styleArchetype },
    })
    return this.toUserDto(user)
  }

  // `sv` ties the token to the password it was issued under (see JwtStrategy).
  private buildAuthResponse(user: UserRecord): AuthResponseDto {
    const token = this.jwt.sign(
      { sub: user.id, email: user.email, role: user.role, sv: user.sessionVersion },
      { expiresIn: isGuestEmail(user.email) ? GUEST_SESSION : ACCOUNT_SESSION },
    )
    return { token, user: this.toUserDto(user) }
  }

  private toUserDto(user: UserRecord): UserDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      styleArchetype: user.styleArchetype,
      xp: user.xp,
      // The stored value goes stale after a missed day; expose the one the user actually has.
      streak: currentStreak(user),
    }
  }
}
