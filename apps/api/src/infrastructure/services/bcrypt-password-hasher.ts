import { Injectable } from '@nestjs/common'
import * as bcrypt from 'bcryptjs'
import type { IPasswordHasher, IPasswordVerifier } from '@chess-openings/domain'

// Same cost as sign-up and the guest accounts.
const BCRYPT_ROUNDS = 10

@Injectable()
export class BcryptPasswordHasher implements IPasswordHasher, IPasswordVerifier {
  hash(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS)
  }

  matches(password: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(password, passwordHash)
  }
}
