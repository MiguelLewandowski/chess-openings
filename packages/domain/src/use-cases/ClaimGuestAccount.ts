import { isGuestEmail } from '../entities/GuestAccount'
import type { IGuestAccountRepository } from '../repositories/IGuestAccountRepository'
import type { IPasswordHasher } from '../services/IPasswordHasher'

export class EmailTakenError extends Error {
  constructor() {
    super('Email already in use.')
  }
}

export interface ClaimGuestAccountInput {
  guestUserId: string
  email: string
  password: string
  name: string | null
}

// Signing up while browsing as a guest: the guest account becomes the new account in place, so
// the lessons, XP, streak and everything else it owns stay with the same user id. The guest mark
// is the e-mail (see GuestAccount), so writing the real e-mail is what removes it.
export class ClaimGuestAccount {
  constructor(
    private readonly accounts: IGuestAccountRepository,
    private readonly hasher: IPasswordHasher,
  ) {}

  // `claimed: false` means there was no guest to convert; the caller signs up as usual.
  async execute({ guestUserId, email, password, name }: ClaimGuestAccountInput): Promise<{ claimed: boolean }> {
    const guest = await this.accounts.findAccount(guestUserId)
    if (!guest || !isGuestEmail(guest.email)) return { claimed: false }

    if (await this.accounts.isEmailTaken(email)) throw new EmailTakenError()

    const passwordHash = await this.hasher.hash(password)
    await this.accounts.convertGuest(guestUserId, { email, passwordHash, name })
    return { claimed: true }
  }
}
