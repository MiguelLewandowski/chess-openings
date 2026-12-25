import { isNoise, readFailure, type RawFailure } from '../entities/AppError'
import { errorAlertEmail, mayTellNow, needsTelling, type UntoldError } from '../entities/AppErrorAlert'
import { CONTACT_EMAIL } from '../entities/PreviewNote'
import { metricsDay } from '../metrics/ProductEvent'
import type { IAppErrorRepository } from '../repositories/IAppErrorRepository'
import type { IMailer } from '../services/IMailer'
import type { IVisitorHasher } from '../services/IVisitorHasher'

const DAY_MS = 24 * 60 * 60 * 1000

// The browser's reports come from outside: made-up ones cannot fill the database. The errors already
// known go on being counted past this.
export const MAX_NEW_ERRORS_PER_DAY = 100

export interface ReportedFailure extends RawFailure {
  at: Date
  // The account or the address it happened to. Only its code of the day is kept.
  who: string | null
}

export class RecordAppError {
  constructor(
    private readonly errors: IAppErrorRepository,
    private readonly visitors: IVisitorHasher,
  ) {}

  async execute(reported: ReportedFailure): Promise<{ recorded: boolean }> {
    if (isNoise(reported)) return { recorded: false }
    const failure = readFailure(reported)
    const { at, who } = reported
    if (!(await this.errors.isKnown(failure.fingerprint))) {
      const fresh = await this.errors.countNewSince(new Date(at.getTime() - DAY_MS))
      if (fresh >= MAX_NEW_ERRORS_PER_DAY) return { recorded: false }
    }
    const day = metricsDay(at)
    const hashes = who ? await this.visitors.hash(day, who, reported.userAgent ?? '') : null
    await this.errors.add({ failure, at, day, person: hashes?.visitor ?? null })
    return { recorded: true }
  }
}

// Tells the owner what broke, a few minutes after. Safe to repeat and to run twice at the same time.
export class TellHouseOfErrors {
  // A mail server may deliver the e-mail and still answer with a failure. Each try counts as an e-mail
  // sent, so trying again never becomes a flood.
  private tries: Date[] = []

  constructor(
    private readonly errors: IAppErrorRepository,
    private readonly mailer: IMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // How many errors the e-mail told of.
  async execute(webOrigin: string): Promise<number> {
    const now = this.now()
    const untold = (await this.errors.findUntold()).filter((error) => needsTelling(error, now))
    if (untold.length === 0) return 0
    const dayAgo = new Date(now.getTime() - DAY_MS)
    this.tries = this.tries.filter((at) => at > dayAgo)
    if (!mayTellNow([...(await this.errors.alertsSince(dayAgo)), ...this.tries], now)) return 0

    const mine: UntoldError[] = []
    for (const error of untold) if (await this.errors.claimAlert(error, now)) mine.push(error)
    if (mine.length === 0) return 0
    try {
      await this.mailer.send({ to: CONTACT_EMAIL, ...errorAlertEmail(mine, `${webOrigin.replace(/\/+$/, '')}/admin/erros`) })
    } catch (error) {
      this.tries.push(now)
      for (const claimed of mine) await this.errors.releaseAlert(claimed, now)
      throw error
    }
    return mine.length
  }
}
