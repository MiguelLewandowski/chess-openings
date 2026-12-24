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
  constructor(private readonly accounts: IGuestAccountRepository) {}

  async execute({ guestUserId, accountUserId }: MergeGuestIntoAccountInput): Promise<{ merged: boolean }> {
    if (guestUserId === accountUserId) return { merged: false }

    // Judged on what is read under the lock: a guest that became a real account in another tab a
    // moment ago must not be folded away.
    const merged = await this.accounts.merge(guestUserId, accountUserId, (guest, account) =>
      isGuestEmail(guest.email) && !isGuestEmail(account.email) ? planGuestMerge(guest, account) : null,
    )
    return { merged }
  }
}
