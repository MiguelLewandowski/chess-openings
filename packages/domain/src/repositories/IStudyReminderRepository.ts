import type { Language } from '../entities/Language'

// A student who opted in to reminders and has at least one review due now.
export interface ReminderCandidate {
  userId: string
  email: string
  name: string | null
  lastStudyDate: Date | null
  dueCount: number
  oldestDue: Date
  // The course with the most due reviews: the one the e-mail names. Null when only moves of the
  // student's own repertoire are due.
  courseName: string | null
  // Of that course, or of the last one practised.
  language: Language
}

export interface IStudyReminderRepository {
  findCandidates(now: Date): Promise<ReminderCandidate[]>
  /** Records the reminder of `day` (Brasília YYYY-MM-DD). False when that day was already taken. */
  claim(userId: string, day: string): Promise<boolean>
  /** Undoes a claim whose e-mail failed. */
  release(userId: string, day: string): Promise<void>
  /** Keeps the student's choice, so they are not asked again. False when the account does not exist. */
  setEnabled(userId: string, enabled: boolean): Promise<boolean>
}
