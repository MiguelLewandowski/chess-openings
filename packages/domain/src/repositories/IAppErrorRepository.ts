import type { AppFailure } from '../entities/AppError'
import type { UntoldError } from '../entities/AppErrorAlert'

export interface AppErrorOccurrence {
  failure: AppFailure
  at: Date
  // Calendar day in Brasília (see metricsDay).
  day: string
  // Who it happened to, as the code of the day; null when nobody can tell.
  person: string | null
}

export interface IAppErrorRepository {
  isKnown(fingerprint: string): Promise<boolean>
  // How many different errors showed up for the first time from this moment on.
  countNewSince(date: Date): Promise<number>
  // Counts one more, all or nothing. One the owner had solved is open again.
  add(occurrence: AppErrorOccurrence): Promise<void>
  // The open ones never told, or that came back since.
  findUntold(): Promise<UntoldError[]>
  // When each e-mail left, from this moment on.
  alertsSince(date: Date): Promise<Date[]>
  // Takes the turn to tell about an error; false when somebody else took it.
  claimAlert(error: UntoldError, now: Date): Promise<boolean>
  // Gives the turn back when the e-mail did not leave.
  releaseAlert(error: UntoldError, claimedAt: Date): Promise<void>
}
