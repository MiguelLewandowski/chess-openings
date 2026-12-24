import { brasiliaDay } from '@chess-openings/domain'

// "Done for today" is told once a day: the pawns walk and the stamp falls the first time, and
// from then on the page shows them already there. The day lives in a cookie so the server knows
// before drawing; the value is "<userId>:<day>", another student on the same browser starts over.
export const DAY_DONE_COOKIE = 'day-done'

const value = (userId: string, now: Date) => `${userId}:${brasiliaDay(now)}`

export function sawDayDone(raw: string | null | undefined, userId: string, now: Date): boolean {
  return raw !== null && raw !== undefined && (raw === value(userId, now) || raw === encodeURIComponent(value(userId, now)))
}

export function dayDoneCookie(userId: string, now: Date): string {
  return `${DAY_DONE_COOKIE}=${encodeURIComponent(value(userId, now))}; path=/; max-age=86400; samesite=lax`
}
