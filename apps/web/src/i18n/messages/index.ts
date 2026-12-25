import type { Locale } from '../locales'
import { common } from './common'
import { access } from './access'
import { home } from './home'
import { auth } from './auth'
import { diagnosis } from './diagnosis'
import { errors } from './errors'
import { openings } from './openings'
import { profile } from './profile'
import { settings } from './settings'
import { admin } from './admin'
import { lesson } from './lesson'
import { board } from './board'
import { chess } from './chess'
import { quiz } from './quiz'
import { today } from './today'
import { reminders } from './reminders'
import { habit } from './habit'
import { puzzle } from './puzzle'
import { mistakes } from './mistakes'
import { safety } from './safety'
import { coordinates } from './coordinates'
import { trail } from './trail'
import { licenses } from './licenses'
import { courses } from './courses'
import { pawn } from './pawn'
import { sales } from './sales'
import { checkoutAdmin } from './checkout-admin'
import { purchase } from './purchase'
import { appErrors } from './app-errors'
import { book } from './book'
import { legal } from './legal'
import { play } from './play'
import { challenge } from './challenge'
import { gameEnd } from './gameEnd'
import { assistant } from './assistant'
import { repertoire } from './repertoire'

// Every area of the interface. Add the new area here; its type comes from the Portuguese text.
const AREAS = {
  common,
  access,
  home,
  auth,
  diagnosis,
  errors,
  openings,
  profile,
  settings,
  admin,
  lesson,
  board,
  chess,
  quiz,
  today,
  reminders,
  habit,
  puzzle,
  mistakes,
  safety,
  coordinates,
  trail,
  licenses,
  courses,
  pawn,
  sales,
  checkoutAdmin,
  purchase,
  appErrors,
  book,
  legal,
  play,
  challenge,
  gameEnd,
  assistant,
  repertoire,
}

type Areas = typeof AREAS
export type Messages = { [Area in keyof Areas]: Areas[Area]['pt'] }

export const MESSAGE_AREAS: { [Area in keyof Areas]: Areas[Area] } = AREAS

export function messagesFor(locale: Locale): Messages {
  const entries = Object.entries(AREAS).map(([area, byLocale]) => [area, byLocale[locale]])
  return Object.fromEntries(entries) as Messages
}
