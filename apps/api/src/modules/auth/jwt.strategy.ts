import { Injectable, UnauthorizedException } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { getSessionSecret } from '../../common/env'
import { PrismaService } from '../../infrastructure/prisma.service'

interface JwtPayload {
  sub: string
  email: string
  role: string
  // Session version at issue time; tokens from before `sv` existed count as version 0.
  sv?: number
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getSessionSecret(),
    })
  }

  // A password reset bumps the user's session version, so every token issued before it stops
  // working: a stolen session dies with the old password. So does the token of a deleted account.
  // One primary-key read per request.
  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { sessionVersion: true } })
    if (user?.sessionVersion !== (payload.sv ?? 0)) throw new UnauthorizedException('Session expired.')
    return { userId: payload.sub, email: payload.email, role: payload.role, sessionVersion: payload.sv ?? 0 }
  }
}
