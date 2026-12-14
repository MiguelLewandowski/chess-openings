import { isGuestEmail } from '../entities/GuestAccount'
import { planGuestMerge } from '../entities/GuestMerge'
import type { IGuestAccountRepository } from '../repositories/IGuestAccountRepository'

export interface MergeGuestIntoAccountInput {
  guestUserId: string
  accountUserId: string
}

// Logging into an existing account while browsing as a guest: what the guest did is folded into
// the account (rules in planGuestMerge) and the guest is deleted, so it can only happen once.
export class MergeGuestIntoAccount {
  constructor(
    private readonly accounts: IGuestAccountRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ guestUserId, accountUserId }: MergeGuestIntoAccountInput): Promise<{ merged: boolean }> {
    if (guestUserId === accountUserId) return { merged: false }

    const [guestIdentity, accountIdentity] = await Promise.all([
      this.accounts.findAccount(guestUserId),
      this.accounts.findAccount(accountUserId),
    ])
    if (!guestIdentity || !accountIdentity || !isGuestEmail(guestIdentity.email) || isGuestEmail(accountIdentity.email)) {
      return { merged: false }
    }

    const [guest, account] = await Promise.all([
      this.accounts.loadSnapshot(guestUserId),
      this.accounts.loadSnapshot(accountUserId),
    ])
    if (!guest || !account) return { merged: false }

    await this.accounts.applyMerge(planGuestMerge(guest, account, this.now()))
    return { merged: true }
  }
}
