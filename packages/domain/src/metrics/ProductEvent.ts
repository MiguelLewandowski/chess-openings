import { isGuestEmail } from '../entities/GuestAccount'

// What the app records about how it is used. Only what the owner's numbers need: a visit is an
// anonymous daily hash, never linked to an account; the others keep the account.
export type ProductEventType = 'visit' | 'lesson_start' | 'signup' | 'session_done'

export interface ProductEvent {
  type: ProductEventType
  // Calendar day in Brasília (see metricsDay).
  day: string
  // Dedupe key: one visit per visitor a day, one start per account and lesson a day, one
  // sign-up, one finished session per account a day.
  key: string
  visitor: string | null
  // Only on a visit: hash of the day's salt and the address alone, to cap browsers per address.
  address: string | null
  userId: string | null
  lessonId: string | null
}

// More browsers than this from one address in a day stop counting: a script rotating user
// agents cannot inflate the visitors. A household or an office rarely goes past it.
export const MAX_VISITORS_PER_ADDRESS = 5

// The owner reads the numbers in Brasília time. Brazil has had no daylight saving time since
// 2019, so a fixed offset is exact and needs no time zone database.
export const METRICS_UTC_OFFSET_MINUTES = -180
const DAY_MS = 24 * 60 * 60 * 1000

export function metricsDay(date: Date): string {
  return new Date(date.getTime() + METRICS_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10)
}

const dayNumber = (day: string): number => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS)
const dayFromNumber = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10)

export function addDays(day: string, days: number): string {
  return dayFromNumber(dayNumber(day) + days)
}

export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from)
}

// Monday of the week the day is in.
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7))
}

// Crawlers, link previews (WhatsApp, Slack…) and headless browsers are not people. A browser
// that sends no user agent at all is not either.
const BOT_PATTERN = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|node-fetch|axios|go-http/i

export function isLikelyBot(userAgent: string | null | undefined): boolean {
  return !userAgent || BOT_PATTERN.test(userAgent)
}

// Accounts left out of every number: the owner (ADMIN), the seed's demo accounts (@chess.dev)
// and the domains reserved for tests (RFC 2606: example.*, *.test), plus any address the
// deployment lists in METRICS_EXCLUDED_EMAILS. Guests (`.invalid`) are real people.
const INTERNAL_DOMAINS = /@(chess\.dev|example\.(com|org|net)|test\.com|[^@]+\.test)$/i

export function isInternalAccount(account: { email: string; role: string }, excludedEmails: readonly string[] = []): boolean {
  if (account.role === 'ADMIN') return true
  const email = account.email.toLowerCase()
  if (isGuestEmail(email)) return false
  return INTERNAL_DOMAINS.test(email) || excludedEmails.some((excluded) => excluded.trim().toLowerCase() === email)
}
