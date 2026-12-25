import { describe, it, expect } from 'vitest'
import {
  RedeemAccessCode,
  AccessCodeInvalidError,
  AccessCodeRefundedError,
  AccessCodeExpiredError,
  AccessCodeExhaustedError,
  GuestCannotRedeemError,
} from '../RedeemAccessCode'
import type { AccessCodeRecord, IAccessCodeRepository } from '../../repositories/IAccessCodeRepository'
import type { ICourseAccessRepository } from '../../repositories/ICourseAccessRepository'

const NOW = new Date('2026-12-13T12:00:00Z')

function fakes(codes: AccessCodeRecord[]) {
  const access = new Set<string>()
  const codeRepo: IAccessCodeRepository = {
    findByCode: async (code) => codes.find((c) => c.code === code) ?? null,
    createMany: async () => {},
    // Same contract as the database: one use more only while uses are left, and the access
    // is granted together with it.
    consumeAndGrant: async (codeId, userId) => {
      const code = codes.find((c) => c.id === codeId)
      if (!code || code.usedCount >= code.maxUses) return false
      code.usedCount++
      access.add(`${userId}:${code.course}`)
      return true
    },
  }
  const accessRepo: ICourseAccessRepository = {
    hasAccess: async (userId, course) => access.has(`${userId}:${course}`),
    courseExists: async () => true,
    grant: async (userId, course) => {
      access.add(`${userId}:${course}`)
    },
    revoke: async (userId, course) => {
      access.delete(`${userId}:${course}`)
    },
  }
  const useCase = new RedeemAccessCode(codeRepo, accessRepo, () => NOW)
  return { useCase, access, codes, codeRepo }
}

const code = (overrides: Partial<AccessCodeRecord> = {}): AccessCodeRecord => ({
  id: 'c1',
  code: 'ABCD-EFGH-JKMN',
  course: 'defesa-siciliana',
  maxUses: 1,
  usedCount: 0,
  expiresAt: null,
  ...overrides,
})

describe('RedeemAccessCode', () => {
  it('grants the course of a valid code and spends one use', async () => {
    const { useCase, access, codes } = fakes([code()])
    const result = await useCase.execute({ userId: 'u1', isGuest: false, code: 'abcd efgh jkmn' })

    expect(result).toEqual({ course: 'defesa-siciliana', alreadyHadAccess: false })
    expect(access.has('u1:defesa-siciliana')).toBe(true)
    expect(codes[0].usedCount).toBe(1)
  })

  it('is idempotent: redeeming again keeps the access and spends no other use', async () => {
    const { useCase, codes } = fakes([code({ maxUses: 5 })])
    await useCase.execute({ userId: 'u1', isGuest: false, code: 'ABCD-EFGH-JKMN' })
    const again = await useCase.execute({ userId: 'u1', isGuest: false, code: 'ABCD-EFGH-JKMN' })

    expect(again.alreadyHadAccess).toBe(true)
    expect(codes[0].usedCount).toBe(1)
  })

  it('refuses a code that does not exist', async () => {
    const { useCase } = fakes([code()])
    await expect(useCase.execute({ userId: 'u1', isGuest: false, code: 'ZZZZ-ZZZZ-ZZZZ' })).rejects.toBeInstanceOf(
      AccessCodeInvalidError,
    )
  })

  it('refuses text that cannot be a code without asking the repository', async () => {
    const { useCase } = fakes([])
    await expect(useCase.execute({ userId: 'u1', isGuest: false, code: '???' })).rejects.toBeInstanceOf(AccessCodeInvalidError)
  })

  it('refuses an expired code', async () => {
    const { useCase } = fakes([code({ expiresAt: new Date('2026-12-01T00:00:00Z') })])
    await expect(useCase.execute({ userId: 'u1', isGuest: false, code: 'ABCD-EFGH-JKMN' })).rejects.toBeInstanceOf(
      AccessCodeExpiredError,
    )
  })

  it('says the purchase was refunded instead of calling the code expired', async () => {
    const { useCase } = fakes([code({ maxUses: 0, usedCount: 1, expiresAt: new Date('2026-12-01T00:00:00Z') })])
    await expect(useCase.execute({ userId: 'u1', isGuest: false, code: 'ABCD-EFGH-JKMN' })).rejects.toBeInstanceOf(
      AccessCodeRefundedError,
    )
  })

  it('refuses a code with no uses left', async () => {
    const { useCase } = fakes([code({ maxUses: 1, usedCount: 1 })])
    await expect(useCase.execute({ userId: 'u2', isGuest: false, code: 'ABCD-EFGH-JKMN' })).rejects.toBeInstanceOf(
      AccessCodeExhaustedError,
    )
  })

  it('refuses when the last use is taken between the check and the redeem', async () => {
    const { useCase, codeRepo } = fakes([code()])
    // Another student spends the last use right after this one read the code.
    codeRepo.consumeAndGrant = async () => false
    await expect(useCase.execute({ userId: 'u3', isGuest: false, code: 'ABCD-EFGH-JKMN' })).rejects.toBeInstanceOf(
      AccessCodeExhaustedError,
    )
  })

  it('refuses a guest: the access would be lost with the guest cookie', async () => {
    const { useCase, codes } = fakes([code()])
    await expect(useCase.execute({ userId: 'g1', isGuest: true, code: 'ABCD-EFGH-JKMN' })).rejects.toBeInstanceOf(
      GuestCannotRedeemError,
    )
    expect(codes[0].usedCount).toBe(0)
  })
})
