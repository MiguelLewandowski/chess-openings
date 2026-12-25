import { accessCodeStatus, normalizeAccessCode } from '../entities/AccessCode'
import type { IAccessCodeRepository } from '../repositories/IAccessCodeRepository'
import type { ICourseAccessRepository } from '../repositories/ICourseAccessRepository'

export class AccessCodeInvalidError extends Error {
  constructor() {
    super('Código não encontrado. Confira se digitou igual ao que recebeu.')
  }
}

export class AccessCodeExpiredError extends Error {
  constructor() {
    super('Este código venceu. Fale com quem vendeu o curso.')
  }
}

export class AccessCodeExhaustedError extends Error {
  constructor() {
    super('Este código já foi usado. Fale com quem vendeu o curso.')
  }
}

export class AccessCodeRefundedError extends Error {
  constructor() {
    super('A compra deste código foi devolvida, e ele não abre mais o curso.')
  }
}

export class GuestCannotRedeemError extends Error {
  constructor() {
    super('Crie uma conta para usar o código: assim o curso fica salvo com você.')
  }
}

export interface RedeemAccessCodeInput {
  userId: string
  // A guest account lives in one browser's cookie: a paid access given to it would be lost
  // with the cookie, so guests must create an account first.
  isGuest: boolean
  code: string
}

export interface RedeemAccessCodeResult {
  course: string
  alreadyHadAccess: boolean
}

export class RedeemAccessCode {
  constructor(
    private readonly codes: IAccessCodeRepository,
    private readonly access: ICourseAccessRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ userId, isGuest, code }: RedeemAccessCodeInput): Promise<RedeemAccessCodeResult> {
    if (isGuest) throw new GuestCannotRedeemError()

    const normalized = normalizeAccessCode(code)
    const found = normalized ? await this.codes.findByCode(normalized) : null
    if (!found) throw new AccessCodeInvalidError()

    // Idempotent: whoever already has the course keeps it and spends no other use, even if
    // the code has since expired or run out (a second click, a reloaded page).
    if (await this.access.hasAccess(userId, found.course)) return { course: found.course, alreadyHadAccess: true }

    const status = accessCodeStatus(found, this.now())
    if (status === 'refunded') throw new AccessCodeRefundedError()
    if (status === 'expired') throw new AccessCodeExpiredError()
    if (status === 'used') throw new AccessCodeExhaustedError()
    if (!(await this.codes.consumeAndGrant(found.id, userId))) throw new AccessCodeExhaustedError()

    return { course: found.course, alreadyHadAccess: false }
  }
}
