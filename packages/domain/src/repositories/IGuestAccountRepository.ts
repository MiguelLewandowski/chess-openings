import type { AccountSnapshot, GuestMergePlan } from '../entities/GuestMerge'

export interface AccountIdentity {
  id: string
  email: string
}

export interface GuestConversion {
  email: string
  passwordHash: string
  name: string | null
}

export interface IGuestAccountRepository {
  findAccount(userId: string): Promise<AccountIdentity | null>
  isEmailTaken(email: string): Promise<boolean>
  // Turns the guest into a real account in place (same id, so every row it owns stays). Throws
  // EmailTakenError when the e-mail was taken in the meantime.
  convertGuest(userId: string, data: GuestConversion): Promise<void>
  loadSnapshot(userId: string): Promise<AccountSnapshot | null>
  // Moves what the plan lists, updates the account and deletes the guest, all or nothing.
  applyMerge(plan: GuestMergePlan): Promise<void>
}
