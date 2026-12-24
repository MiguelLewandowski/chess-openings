import type { LegalPages } from '@/i18n/legal-pages'
import { LOCALE_COOKIE } from '@/i18n/locales'
import { BOARD_SIZE_COOKIE } from './board-size'
import { DAY_DONE_COOKIE } from './day-done'
import { REVIEWED_TODAY_COOKIE } from './review-session'
import { SESSION_COOKIE } from './session'
import { SIDEBAR_COOKIE } from './sidebar-preference'
import { THEME_COOKIE } from './theme-preference'
import { KNOWS_MOVES_COOKIE, SKIP_RULES_COOKIE } from './trail'

type CookieWords = LegalPages['privacy']['cookies']

export interface SiteCookie {
  name: string
  use: keyof CookieWords['uses']
  life: keyof CookieWords['lives']
}

// Every cookie the site writes, as the privacy page lists them. A new cookie goes here and in
// i18n/legal-pages.ts, or the test beside this file fails.
export const SITE_COOKIES: readonly SiteCookie[] = [
  { name: SESSION_COOKIE, use: 'session', life: 'session' },
  { name: LOCALE_COOKIE, use: 'locale', life: 'year' },
  { name: THEME_COOKIE, use: 'theme', life: 'year' },
  { name: SIDEBAR_COOKIE, use: 'sidebar', life: 'year' },
  { name: BOARD_SIZE_COOKIE, use: 'boardSize', life: 'year' },
  { name: REVIEWED_TODAY_COOKIE, use: 'reviewedToday', life: 'midnight' },
  { name: DAY_DONE_COOKIE, use: 'dayDone', life: 'day' },
  { name: KNOWS_MOVES_COOKIE, use: 'knowsMoves', life: 'year' },
  { name: SKIP_RULES_COOKIE, use: 'skipRules', life: 'year' },
]
