import type { Language } from './Language'
import type { GamePlatform, PieceColor } from '../services/IGameHistorySource'

// A player asked, from the diagnosis, for a course the catalog does not have yet.
export interface CourseRequest {
  // The family as the platform wrote it, without the variation after a comma.
  family: string
  // The same family whatever the platform's spelling ("Queen's Gambit" / "Queens Gambit").
  familyKey: string
  color: PieceColor
  platform: GamePlatform
  // The interface language: the language the course would be wanted in.
  language: Language
  // Set when the player was signed in, so they can be told when the course comes out.
  userId: string | null
  // Who asked: "user:<id>" or "visitor:<code that only lasts the day>". One request per requester, opening,
  // color and day.
  requester: string
  // Day of the request in Brasília (YYYY-MM-DD), the day the visitor's code belongs to.
  day: string
}

export const COURSE_REQUEST_FAMILY_MAX = 80

/** The family without the variation some platforms append after a comma ("..., Najdorf"). */
export function openingFamilyOnly(family: string): string {
  return family.split(',')[0].replace(/\s+/g, ' ').trim()
}

/** Lowercase, without apostrophes, hyphens or repeated spaces: one key per family. */
export function openingFamilyKey(family: string): string {
  return openingFamilyOnly(family)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
