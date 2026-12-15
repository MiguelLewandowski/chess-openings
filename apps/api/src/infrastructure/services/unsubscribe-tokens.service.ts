import { Injectable } from '@nestjs/common'
import { createHmac, timingSafeEqual } from 'crypto'
import type { IUnsubscribeTokens } from '@chess-openings/domain'
import { getSessionSecret } from '../../common/env'

// `<userId>.<HMAC>`: stateless, so an old e-mail keeps working without a token table. The key is
// derived from SESSION_SECRET with a purpose label, so this token can never pass as a session
// (and no new variable is needed in production).
@Injectable()
export class UnsubscribeTokensService implements IUnsubscribeTokens {
  sign(userId: string): string {
    return `${userId}.${this.mac(userId)}`
  }

  verify(token: string): string | null {
    const dot = token.lastIndexOf('.')
    if (dot <= 0) return null
    const userId = token.slice(0, dot)
    const given = Buffer.from(token.slice(dot + 1))
    const expected = Buffer.from(this.mac(userId))
    return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null
  }

  private mac(userId: string): string {
    return createHmac('sha256', getSessionSecret()).update(`study-reminder-unsubscribe:${userId}`).digest('base64url')
  }
}
