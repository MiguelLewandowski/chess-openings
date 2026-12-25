import type { ErrorOrigin } from '../entities/AppError'

// One line of the owner's list of errors.
export interface OpenAppError {
  id: string
  origin: ErrorOrigin
  place: string
  kind: string
  message: string
  trace: string | null
  version: string | null
  firstSeenAt: string
  lastSeenAt: string
  // Every time it happened, and the times and different people of the last days.
  total: number
  lately: number
  people: number
  // Set when it happened again after being solved.
  returnedAt: string | null
}

export interface AppErrorList {
  errors: OpenAppError[]
  // Errors of the same days already marked as solved.
  solved: number
}

export const ERROR_LIST_DAYS = 7
