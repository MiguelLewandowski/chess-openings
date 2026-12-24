import { describe, expect, it } from 'vitest'
import type { IAccountRepository, OwnAccount } from '../../repositories/IAccountRepository'
import { AccountNotDeletableError, DeleteOwnAccount, WrongPasswordError } from '../DeleteOwnAccount'

function setup(account: Partial<OwnAccount> | null, { blocked = false } = {}) {
  const deleted: string[] = []
  const accounts: IAccountRepository = {
    find: async (id) => account && { id, email: 'ana@example.com', role: 'STUDENT', passwordHash: 'hashed:certa', ...account },
    delete: async (id) => {
      if (blocked) return false
      deleted.push(id)
      return true
    },
  }
  const useCase = new DeleteOwnAccount(accounts, { matches: async (password, hash) => hash === `hashed:${password}` })
  return { useCase, deleted }
}

describe('DeleteOwnAccount', () => {
  it('deletes an account that gives its password', async () => {
    const { useCase, deleted } = setup({ passwordHash: 'hashed:certa' })
    await useCase.execute({ userId: 'u', password: 'certa' })
    expect(deleted).toEqual(['u'])
  })

  it.each([null, '', 'errada'])('refuses an account with the password %j', async (password) => {
    const { useCase, deleted } = setup({ passwordHash: 'hashed:certa' })
    await expect(useCase.execute({ userId: 'u', password })).rejects.toBeInstanceOf(WrongPasswordError)
    expect(deleted).toEqual([])
  })

  // The first guests were born with a random password nobody ever saw.
  it.each([null, 'hashed:sorteada'])('deletes a guest without asking for a password (stored: %j)', async (passwordHash) => {
    const { useCase, deleted } = setup({ email: 'visitante-1@visitante.invalid', passwordHash })
    await useCase.execute({ userId: 'g', password: null })
    expect(deleted).toEqual(['g'])
  })

  it.each(['ADMIN', 'TEACHER'] as const)('refuses the account of a %s, right password or not', async (role) => {
    const { useCase, deleted } = setup({ role, passwordHash: 'hashed:certa' })
    await expect(useCase.execute({ userId: 'u', password: 'certa' })).rejects.toBeInstanceOf(AccountNotDeletableError)
    expect(deleted).toEqual([])
  })

  it('refuses an account with no password stored', async () => {
    const { useCase } = setup({ passwordHash: null })
    await expect(useCase.execute({ userId: 'u', password: 'x' })).rejects.toBeInstanceOf(WrongPasswordError)
  })

  it('refuses an account other data hangs from', async () => {
    const { useCase } = setup({}, { blocked: true })
    await expect(useCase.execute({ userId: 'u', password: 'certa' })).rejects.toBeInstanceOf(AccountNotDeletableError)
  })

  it('has nothing to do for an account already gone', async () => {
    const { useCase, deleted } = setup(null)
    await useCase.execute({ userId: 'u', password: null })
    expect(deleted).toEqual([])
  })
})
