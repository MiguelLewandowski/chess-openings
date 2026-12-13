import { generateAccessCode, type RandomBytes } from '../entities/AccessCode'
import type { IAccessCodeRepository, NewAccessCode } from '../repositories/IAccessCodeRepository'
import type { ICourseAccessRepository } from '../repositories/ICourseAccessRepository'
import { CourseNotFoundError } from './ManageCourseAccess'

export const MAX_ACCESS_CODE_BATCH = 1000

export class InvalidAccessCodeBatchError extends Error {}

export interface GenerateAccessCodesInput {
  course: string
  count: number
  maxUses: number
  expiresAt: Date | null
  createdById: string
  // Free text to find the batch later, e.g. "lote Gumroad do criador X".
  note: string | null
}

// A batch of codes for a course, which the admin hands to a creator (as a CSV) to send to
// whoever bought it on the creator's own checkout.
export class GenerateAccessCodes {
  constructor(
    private readonly codes: IAccessCodeRepository,
    private readonly access: ICourseAccessRepository,
    private readonly randomBytes: RandomBytes,
  ) {}

  async execute(input: GenerateAccessCodesInput): Promise<NewAccessCode[]> {
    const { course, count, maxUses } = input
    if (!Number.isInteger(count) || count < 1 || count > MAX_ACCESS_CODE_BATCH) {
      throw new InvalidAccessCodeBatchError(`Gere de 1 a ${MAX_ACCESS_CODE_BATCH} códigos por vez.`)
    }
    if (!Number.isInteger(maxUses) || maxUses < 1) throw new InvalidAccessCodeBatchError('Cada código precisa valer ao menos um uso.')
    if (!(await this.access.courseExists(course))) throw new CourseNotFoundError(course)

    // A repeated code is astronomically unlikely, but a Set costs nothing and rules it out.
    const unique = new Set<string>()
    while (unique.size < count) unique.add(generateAccessCode(this.randomBytes))

    const batch = [...unique].map((code) => ({
      code,
      course,
      maxUses,
      expiresAt: input.expiresAt,
      createdById: input.createdById,
      note: input.note,
    }))
    await this.codes.createMany(batch)
    return batch
  }
}
