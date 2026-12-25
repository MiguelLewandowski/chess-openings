import { isGuestEmail } from '../entities/GuestAccount'

// What the app records about how it is used. Only what the owner's numbers need: a visit is an
// anonymous daily hash, never linked to an account; the account's own events keep the account.
// demo_done (the landing's lesson played to its end) and diagnosis_ready (a diagnosis on the
// screen) are the visitor's too: the same hash, no account and no player's name. So are course_view
// (the page of a course) and buy_click (the link to its author's checkout).
export const VISITOR_EVENTS = ['visit', 'demo_done', 'diagnosis_ready', 'course_view', 'buy_click'] as const
export type VisitorEventType = (typeof VISITOR_EVENTS)[number]
export type ProductEventType = VisitorEventType | 'lesson_start' | 'signup' | 'session_done'

// Where a visit came from: one word of this list, never the address of the page before.
export const VISIT_SOURCES = ['direct', 'search', 'youtube', 'whatsapp', 'instagram', 'social', 'chess', 'email', 'other'] as const
export type VisitSource = (typeof VISIT_SOURCES)[number]

// Where the link to the checkout was: the course page, a locked lesson or the end of a free one.
export const BUY_PLACES = ['curso', 'licao', 'fim'] as const
export type BuyPlace = (typeof BUY_PLACES)[number]

export interface ProductEvent {
  type: ProductEventType
  // Calendar day in Brasília (see metricsDay).
  day: string
  // Dedupe key: one of each visitor event per visitor (and course, and place) a day, one start per account and lesson a
  // day, one sign-up, one finished session per account a day.
  key: string
  visitor: string | null
  // Only on a visitor event: hash of the day's salt and the address alone, to cap browsers per address.
  address: string | null
  // Only on a visit and on the page of a course.
  source: VisitSource | null
  // Only on course_view and buy_click: the course (see courseKeyOf) and, on the second, the place.
  course: string | null
  place: BuyPlace | null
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

// Midnight in Brasília.
export function startOfDay(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) - METRICS_UTC_OFFSET_MINUTES * 60_000)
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
