import { describe, it, expect } from 'vitest'
import { GenerateAccessCodes, InvalidAccessCodeBatchError } from '../GenerateAccessCodes'
import { CourseNotFoundError } from '../ManageCourseAccess'
import type { IAccessCodeRepository, NewAccessCode } from '../../repositories/IAccessCodeRepository'
import type { ICourseAccessRepository } from '../../repositories/ICourseAccessRepository'

function fakes(courses: string[]) {
  const saved: NewAccessCode[] = []
  const codeRepo: IAccessCodeRepository = {
    findByCode: async () => null,
    createMany: async (codes) => {
      saved.push(...codes)
    },
    consumeAndGrant: async () => false,
  }
  const accessRepo: ICourseAccessRepository = {
    hasAccess: async () => false,
    courseExists: async (course) => courses.includes(course),
    grant: async () => {},
    revoke: async () => {},
  }
  // Small deterministic generator (LCG): varied bytes without depending on Node's crypto.
  let seed = 42
  const random = (size: number) =>
    Uint8Array.from({ length: size }, () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed >> 23
    })
  return { useCase: new GenerateAccessCodes(codeRepo, accessRepo, random), saved }
}

describe('GenerateAccessCodes', () => {
  it('creates a batch of distinct codes for the course, with who made it and the note', async () => {
    const { useCase, saved } = fakes(['defesa-siciliana'])
    const expiresAt = new Date('2027-01-31T00:00:00Z')
    const codes = await useCase.execute({
      course: 'defesa-siciliana',
      count: 100,
      maxUses: 1,
      expiresAt,
      createdById: 'admin1',
      note: 'lote Gumroad do criador X',
    })

    expect(codes).toHaveLength(100)
    expect(new Set(codes.map((c) => c.code)).size).toBe(100)
    expect(saved).toHaveLength(100)
    expect(saved[0]).toMatchObject({ course: 'defesa-siciliana', maxUses: 1, expiresAt, createdById: 'admin1', note: 'lote Gumroad do criador X' })
  })

  it('refuses a course that does not exist', async () => {
    const { useCase } = fakes([])
    await expect(
      useCase.execute({ course: 'nada', count: 1, maxUses: 1, expiresAt: null, createdById: 'a', note: null }),
    ).rejects.toBeInstanceOf(CourseNotFoundError)
  })

  it('refuses an empty or oversized batch and a code with no uses', async () => {
    const { useCase } = fakes(['c'])
    const base = { course: 'c', count: 1, maxUses: 1, expiresAt: null, createdById: 'a', note: null }
    await expect(useCase.execute({ ...base, count: 0 })).rejects.toBeInstanceOf(InvalidAccessCodeBatchError)
    await expect(useCase.execute({ ...base, count: 1001 })).rejects.toBeInstanceOf(InvalidAccessCodeBatchError)
    await expect(useCase.execute({ ...base, maxUses: 0 })).rejects.toBeInstanceOf(InvalidAccessCodeBatchError)
  })
})
