import { describe, it, expect } from 'vitest'
import { ClaimGuestAccount, EmailTakenError } from '../ClaimGuestAccount'
import { MergeGuestIntoAccount } from '../MergeGuestIntoAccount'
import type { AccountSnapshot, GuestMergePlan } from '../../entities/GuestMerge'
import type { GuestConversion, IGuestAccountRepository } from '../../repositories/IGuestAccountRepository'
import { accountSnapshot } from '../../entities/__tests__/account-snapshot'
import type { IPasswordHasher } from '../../services/IPasswordHasher'

const NOW = new Date('2026-12-14T15:00:00Z')
const GUEST = 'visitante-1@visitante.invalid'

function fakes(accounts: Record<string, string>, snapshots: Record<string, Partial<AccountSnapshot>> = {}) {
  const conversions: { userId: string; data: GuestConversion }[] = []
  const merges: GuestMergePlan[] = []
  const repo: IGuestAccountRepository = {
    findAccount: async (id) => (accounts[id] ? { id, email: accounts[id] } : null),
    isEmailTaken: async (email) => Object.values(accounts).includes(email),
    convertGuest: async (userId, data) => {
      conversions.push({ userId, data })
      accounts[userId] = data.email
    },
    merge: async (guestId, accountId, planMerge) => {
      const snapshot = (id: string) => (accounts[id] ? accountSnapshot({ userId: id, email: accounts[id], ...snapshots[id] }) : null)
      const [guest, account] = [snapshot(guestId), snapshot(accountId)]
      const plan = guest && account && planMerge(guest, account)
      if (!plan) return false
      merges.push(plan)
      delete accounts[plan.guestId]
      return true
    },
  }
  const hasher: IPasswordHasher = { hash: async (p) => `hashed:${p}` }
  return { repo, hasher, conversions, merges, accounts }
}

describe('ClaimGuestAccount', () => {
  it('turns the guest into the new account, keeping its id', async () => {
    const { repo, hasher, conversions } = fakes({ g: GUEST })
    const result = await new ClaimGuestAccount(repo, hasher).execute({
      guestUserId: 'g',
      email: 'ana@example.com',
      password: 'segredo123',
      name: 'Ana',
    })

    expect(result).toEqual({ claimed: true })
    expect(conversions).toEqual([
      { userId: 'g', data: { email: 'ana@example.com', passwordHash: 'hashed:segredo123', name: 'Ana' } },
    ])
  })

  it('refuses an e-mail already in use', async () => {
    const { repo, hasher, conversions } = fakes({ g: GUEST, other: 'ana@example.com' })
    await expect(
      new ClaimGuestAccount(repo, hasher).execute({ guestUserId: 'g', email: 'ana@example.com', password: 'x'.repeat(8), name: null }),
    ).rejects.toBeInstanceOf(EmailTakenError)
    expect(conversions).toEqual([])
  })

  it('does nothing for an account that is not a guest', async () => {
    const { repo, hasher, conversions } = fakes({ real: 'bia@example.com' })
    const result = await new ClaimGuestAccount(repo, hasher).execute({
      guestUserId: 'real',
      email: 'novo@example.com',
      password: 'segredo123',
      name: null,
    })
    expect(result).toEqual({ claimed: false })
    expect(conversions).toEqual([])
  })

  it('does nothing when the guest no longer exists', async () => {
    const { repo, hasher } = fakes({})
    const result = await new ClaimGuestAccount(repo, hasher).execute({
      guestUserId: 'gone',
      email: 'novo@example.com',
      password: 'segredo123',
      name: null,
    })
    expect(result).toEqual({ claimed: false })
  })
})

describe('MergeGuestIntoAccount', () => {
  it('folds the guest into the account and deletes it', async () => {
    const { repo, merges, accounts } = fakes(
      { g: GUEST, acc: 'ana@example.com' },
      { g: { xp: 20, progress: [{ exerciseId: 'e1', updatedAt: NOW, rank: 5 }] }, acc: { xp: 50 } },
    )

    const result = await new MergeGuestIntoAccount(repo).execute({ guestUserId: 'g', accountUserId: 'acc' })

    expect(result).toEqual({ merged: true })
    expect(merges).toHaveLength(1)
    expect(merges[0]).toMatchObject({ guestId: 'g', accountId: 'acc', progressFromGuest: ['e1'] })
    expect(merges[0].user.xp).toBe(70)
    expect(accounts.g).toBeUndefined()
  })

  it('runs only once: a second call finds no guest', async () => {
    const { repo, merges } = fakes({ g: GUEST, acc: 'ana@example.com' })
    const useCase = new MergeGuestIntoAccount(repo)
    await useCase.execute({ guestUserId: 'g', accountUserId: 'acc' })
    const second = await useCase.execute({ guestUserId: 'g', accountUserId: 'acc' })

    expect(second).toEqual({ merged: false })
    expect(merges).toHaveLength(1)
  })

  it('never merges a real account into another, nor an account into itself', async () => {
    const { repo, merges } = fakes({ real: 'bia@example.com', acc: 'ana@example.com', g: GUEST })
    const useCase = new MergeGuestIntoAccount(repo)

    expect(await useCase.execute({ guestUserId: 'real', accountUserId: 'acc' })).toEqual({ merged: false })
    expect(await useCase.execute({ guestUserId: 'g', accountUserId: 'g' })).toEqual({ merged: false })
    expect(merges).toEqual([])
  })

  it('never merges into another guest', async () => {
    const { repo, merges } = fakes({ g: GUEST, g2: 'visitante-2@visitante.invalid' })
    expect(await new MergeGuestIntoAccount(repo).execute({ guestUserId: 'g', accountUserId: 'g2' })).toEqual({
      merged: false,
    })
    expect(merges).toEqual([])
  })
})
