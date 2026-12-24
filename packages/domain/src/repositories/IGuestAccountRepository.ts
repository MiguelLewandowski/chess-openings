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

export type PlanMerge = (guest: AccountSnapshot, account: AccountSnapshot) => GuestMergePlan | null

export interface IGuestAccountRepository {
  findAccount(userId: string): Promise<AccountIdentity | null>
  isEmailTaken(email: string): Promise<boolean>
  // Turns the guest into a real account in place (same id, so every row it owns stays). Throws
  // EmailTakenError when the e-mail was taken in the meantime.
  convertGuest(userId: string, data: GuestConversion): Promise<void>
  // Reads both accounts, asks for the plan and applies it (the guest is deleted at the end) under
  // one lock on the two: nothing either of them earns meanwhile is lost, and a second merge of the
  // same guest finds it gone. False when an account no longer exists or there is no plan.
  merge(guestId: string, accountId: string, plan: PlanMerge): Promise<boolean>
}
