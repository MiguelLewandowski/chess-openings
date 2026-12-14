import { Injectable } from '@nestjs/common'
import { createHash, randomBytes } from 'crypto'
import type { ISecretTokens } from '@chess-openings/domain'

// 32 random bytes: unguessable, so a fast hash (SHA-256) is enough to store it. A password
// needs bcrypt because people choose weak ones; this token is never chosen by anyone.
@Injectable()
export class SecretTokensService implements ISecretTokens {
  generate(): string {
    return randomBytes(32).toString('base64url')
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }
}
