import { CLOSED_COUNTRIES, MAIL_SENDER } from '@chess-openings/domain'

// Environment access with a hard failure in production.
//
// Every secret used to have an inline fallback (`?? 'chess-dev-secret'`). That made a
// missing variable invisible: the API would boot and sign JWTs with a value published in
// the repository, so anyone could forge an ADMIN token. Production must refuse to start
// instead; development keeps the convenience default.

const isProduction = (): boolean => process.env.NODE_ENV === 'production'

/**
 * Reads a required variable. In production a missing value throws; outside production it
 * falls back to `devFallback` so `pnpm dev` works without a fully populated .env.
 */
export function requireEnv(name: string, devFallback: string): string {
  const value = process.env[name]
  if (value) return value

  if (isProduction()) {
    throw new Error(
      `Missing required environment variable ${name}. ` +
        'Set it in the deployment environment before starting the API.',
    )
  }

  return devFallback
}

// Fallback shared by the JWT signer and the JWT verifier: both must derive the secret the
// same way, or tokens issued at login would fail verification on the next request.
export const SESSION_SECRET_DEV_FALLBACK = 'chess-dev-secret'

export const getSessionSecret = (): string =>
  requireEnv('SESSION_SECRET', SESSION_SECRET_DEV_FALLBACK)

/** Browser origin allowed to call the API. The web calls it from the server, not the browser. */
export const getWebOrigin = (): string => requireEnv('WEB_ORIGIN', 'http://localhost:3000')

// Shared between the web server and the API: proves that a client IP header came from our own
// web server (which reads it from the platform's proxy) and not from whoever called the API.
export const CLIENT_IP_SECRET_DEV_FALLBACK = 'chess-dev-client-ip-secret'

export const getClientIpSecret = (): string => requireEnv('CLIENT_IP_SECRET', CLIENT_IP_SECRET_DEV_FALLBACK)

// Not a secret: a tuning knob with a safe default, so production does not require it.
// How long the diagnosis waits for a platform's games before going on with the ones it has.
export const GAME_SOURCE_DEADLINE_MS_DEFAULT = 25_000

export function getGameSourceDeadlineMs(): number {
  const value = Number(process.env.GAME_SOURCE_DEADLINE_MS)
  return Number.isFinite(value) && value > 0 ? value : GAME_SOURCE_DEADLINE_MS_DEFAULT
}

// Outgoing e-mail (password reset). Read only in production, by the SMTP mailer, on the first
// send; development and tests use the in-memory mailer and never need them.
export interface SmtpConfig {
  host: string
  port: number
  user: string
  pass: string
}

export function getSmtpConfig(): SmtpConfig {
  return {
    host: requireEnv('SMTP_HOST', 'localhost'),
    port: Number(requireEnv('SMTP_PORT', '587')),
    user: requireEnv('SMTP_USER', ''),
    pass: requireEnv('SMTP_PASS', ''),
  }
}

export const getMailFrom = (): string => requireEnv('MAIL_FROM', MAIL_SENDER)

// Where the outside world reaches this API, for the address given to the sales platforms. Railway
// names the service's public domain by itself; PUBLIC_API_URL is for any other host. The web cannot
// tell: it calls the API by the private network. Null in production when nothing says it, and for an
// address of that private network: showing one would lose every sale.
export function getPublicApiUrl(): string | null {
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
  const url = process.env.PUBLIC_API_URL?.trim() || (domain ? `https://${domain}/api` : null)
  if (!url) return isProduction() ? null : `http://localhost:${process.env.PORT ?? 3001}/api`
  if (!URL.canParse(url) || new URL(url).hostname.endsWith('.internal')) return null
  return url.replace(/\/+$/, '')
}

// The secret each sales platform proves its notices with. Without one, its address does not exist
// (404), so neither is required to start: only whoever sells on that platform sets it.
export const getHotmartWebhookToken = (): string | null => process.env.HOTMART_WEBHOOK_TOKEN?.trim() || null
export const getKiwifyWebhookToken = (): string | null => process.env.KIWIFY_WEBHOOK_TOKEN?.trim() || null

// The house's own checkout. Without the key nothing about buying here exists. The address is for tests
// against a stand-in.
export interface StripeAccount {
  key: string
  // Real money moves.
  live: boolean
  apiUrl: string | null
}

// Real money takes two deliberate steps in production: the live key and STRIPE_LIVE=true. A live key
// anywhere else, or by itself, is as good as none.
export function getStripeAccount(): StripeAccount | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim()
  if (!key) return null
  const live = !/^(sk|rk)_test_/.test(key)
  if (live && !(isProduction() && process.env.STRIPE_LIVE === 'true')) return null
  return { key, live, apiUrl: (!live && process.env.STRIPE_API_URL?.trim()) || null }
}

export const getStripeWebhookSecret = (): string | null => process.env.STRIPE_WEBHOOK_SECRET?.trim() || null

// On the public site a test key sells to administrators only: anyone else would "buy" with the test
// card everybody knows.
export function isCheckoutOpenTo(role: string | undefined): boolean {
  const account = getStripeAccount()
  return account !== null && getStripeWebhookSecret() !== null && (account.live || !isProduction() || role === 'ADMIN')
}

// Comma-separated country codes; "none" closes no country. Unset: the list of the domain.
export function getClosedCountries(): readonly string[] {
  const list = process.env.SALE_CLOSED_COUNTRIES?.trim().toUpperCase()
  if (!list) return CLOSED_COUNTRIES
  return list.split(',').map((country) => country.trim()).filter((country) => /^[A-Z]{2}$/.test(country))
}

// The course assistant. Without the key it does not exist (404); with it, each course still has to be
// turned on. The model and the address are tuning knobs: the address is for tests against a stand-in.
export const ASSISTANT_MODEL_DEFAULT = 'claude-sonnet-5-6'
export const getAnthropicApiKey = (): string | null => process.env.ANTHROPIC_API_KEY?.trim() || null
export const getAnthropicBaseUrl = (): string | undefined => process.env.ANTHROPIC_BASE_URL?.trim() || undefined
export const getAssistantModel = (): string => process.env.ASSISTANT_MODEL?.trim() || ASSISTANT_MODEL_DEFAULT

// Not a secret: test accounts of the owner to leave out of the numbers (/admin/numeros), as a
// comma-separated list of e-mails. Admins, demo accounts and test domains are already left out.
export function getMetricsExcludedEmails(): string[] {
  return (process.env.METRICS_EXCLUDED_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean)
}

// The evening study reminder (see RemindersScheduler). Off unless set to "true": development and
// the test suite never mail anyone, and production turns it on deliberately.
export const isStudyReminderSchedulerEnabled = (): boolean => process.env.STUDY_REMINDERS_ENABLED === 'true'

// The daily cleanup the privacy page promises (see RetentionScheduler). It deletes for good, so it
// is turned on deliberately too, apart from the reminder.
export const isDataCleanupEnabled = (): boolean => process.env.DATA_CLEANUP_ENABLED === 'true'

// The e-mail that tells the owner what broke (see AppErrorScheduler). On in production; "true" turns
// it on elsewhere, to see one being written.
export const areErrorAlertsEnabled = (): boolean => isProduction() || process.env.ERROR_ALERTS_ENABLED === 'true'

// The commit this server was built from: the hosting names it.
export const getAppVersion = (): string | null => process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) || null
