// An opening can be taught along up to three paths (sister openings of the same family):
// the same first moves, a different choice of our own moves.
export type OpeningStyle = 'POSITIONAL' | 'BALANCED' | 'TACTICAL'

import { DEFAULT_LANGUAGE, LANGUAGES, type Language } from './Language'

// From the calmest to the sharpest: the order the paths are offered in.
export const OPENING_STYLES: readonly OpeningStyle[] = ['POSITIONAL', 'BALANCED', 'TACTICAL']

// The style as part of a course name, in the language of the course (the interface has its own
// labels in the web dictionaries).
export const OPENING_STYLE_NAMES: Record<Language, Record<OpeningStyle, string>> = {
  pt: { POSITIONAL: 'Posicional', BALANCED: 'Equilibrado', TACTICAL: 'Tático' },
  en: { POSITIONAL: 'Positional', BALANCED: 'Balanced', TACTICAL: 'Tactical' },
  es: { POSITIONAL: 'Posicional', BALANCED: 'Equilibrado', TACTICAL: 'Táctico' },
}

export const OPENING_STYLE_LABELS: Record<OpeningStyle, string> = OPENING_STYLE_NAMES.pt

const PATH_SEPARATOR = ' — '

export function pathOpeningName(familyName: string, style: OpeningStyle, language: Language = DEFAULT_LANGUAGE): string {
  return `${familyName}${PATH_SEPARATOR}${OPENING_STYLE_NAMES[language][style]}`
}

// The family keeps no name of its own: it is the part of a path's name before the style.
export function familyNameOf(openingName: string): string {
  const separator = openingName.lastIndexOf(PATH_SEPARATOR)
  return separator >= 0 ? openingName.slice(0, separator) : openingName
}

// The style from its name in any of the languages ("tatico", "Tático", "tactical"), as typed in
// a command line.
export function parseOpeningStyle(text: string): OpeningStyle | null {
  const wanted = fold(text)
  return (
    OPENING_STYLES.find((style) => LANGUAGES.some((language) => fold(OPENING_STYLE_NAMES[language][style]) === wanted)) ??
    null
  )
}

function fold(text: string): string {
  return text.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}
