import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaService } from '../../infrastructure/prisma.service'
import * as bcrypt from 'bcryptjs'
import { randomBytes, randomUUID } from 'crypto'
import { ClaimGuestAccount, EmailTakenError, GUEST_NAME, MergeGuestIntoAccount, currentStreak, guestEmail } from '@chess-openings/domain'
import { PrismaGuestAccountRepository } from '../../infrastructure/repositories/prisma-guest-account.repository'
import { BcryptPasswordHasher } from '../../infrastructure/services/bcrypt-password-hasher'
import type { RegisterDto } from './dto/register.dto'
import type { LoginDto } from './dto/login.dto'
import type { AuthResponseDto, UserDto } from './dto/auth-response.dto'

type UserRecord = {
  id: string
  email: string
  name: string | null
  role: string
  styleArchetype: string | null
  xp: number
  streak: number
  lastStudyDate: Date | null
}

@Injectable()
export class AuthService {
  private readonly claimGuest: ClaimGuestAccount
  private readonly mergeGuest: MergeGuestIntoAccount

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    guestAccounts: PrismaGuestAccountRepository,
    hasher: BcryptPasswordHasher,
  ) {
    this.claimGuest = new ClaimGuestAccount(guestAccounts, hasher)
    this.mergeGuest = new MergeGuestIntoAccount(guestAccounts)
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
        if (claimed) return this.buildAuthResponse(await this.prisma.user.findUniqueOrThrow({ where: { id: currentUserId } }))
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

    return this.buildAuthResponse(user)
  }

  // Logging in while browsing as a guest folds the guest's progress into the account.
  async login(dto: LoginDto, currentUserId?: string): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } })
    if (!user?.password) throw new UnauthorizedException('Invalid credentials.')

    const valid = await bcrypt.compare(dto.password, user.password)
    if (!valid) throw new UnauthorizedException('Invalid credentials.')

    if (currentUserId) {
      const { merged } = await this.mergeGuest.execute({ guestUserId: currentUserId, accountUserId: user.id })
      if (merged) return this.buildAuthResponse(await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
    }

    return this.buildAuthResponse(user)
  }

  // A throwaway student account for someone who wants to try the app before signing up.
  // The password is random and never returned, so the account is reachable only through the
  // token handed back here: losing the session cookie means losing the guest's progress.
  async createGuest(): Promise<AuthResponseDto> {
    const hashed = await bcrypt.hash(randomBytes(32).toString('hex'), 10)
    const user = await this.prisma.user.create({
      data: { email: guestEmail(randomUUID()), password: hashed, name: GUEST_NAME },
    })

    return this.buildAuthResponse(user)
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

  private buildAuthResponse(user: UserRecord): AuthResponseDto {
    const token = this.jwt.sign({ sub: user.id, email: user.email, role: user.role })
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
      streak: currentStreak(user.lastStudyDate, user.streak),
    }
  }
}
