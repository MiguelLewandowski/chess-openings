export interface AccessCodeRecord {
  id: string
  code: string
  course: string
  maxUses: number
  usedCount: number
  expiresAt: Date | null
}

export interface NewAccessCode {
  code: string
  course: string
  maxUses: number
  expiresAt: Date | null
  createdById: string
  note: string | null
}

export interface IAccessCodeRepository {
  findByCode(code: string): Promise<AccessCodeRecord | null>
  createMany(codes: NewAccessCode[]): Promise<void>
  // Spends one use and grants the code's course to the user, as one step: false (and nothing
  // changed) when no use was left by then, so two redeems at once never pass the limit. A user who
  // got the course meanwhile (a second click) spends nothing and gets true.
  consumeAndGrant(codeId: string, userId: string): Promise<boolean>
}
