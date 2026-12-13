// The languages a course (and the interface) can be in. Each course is written in one of them:
// its lessons, comments and opening name stay in that language whatever the interface shows.
export type Language = 'pt' | 'en' | 'es'

export const LANGUAGES: readonly Language[] = ['pt', 'en', 'es']

// The courses imported before languages existed are all Portuguese.
export const DEFAULT_LANGUAGE: Language = 'pt'

const NAMES: Record<string, Language> = {
  english: 'en',
  ingles: 'en',
  espanol: 'es',
  spanish: 'es',
  espanhol: 'es',
  portugues: 'pt',
  portuguese: 'pt',
}

// A language as written in a PGN header or a command line: a code ("en", "pt-BR", "es_419")
// or its name ("English", "inglês"). Null for a language the app does not have.
export function parseLanguage(text: string): Language | null {
  const folded = text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  if (!folded) return null
  const code = folded.split(/[-_]/)[0]
  if ((LANGUAGES as readonly string[]).includes(code)) return code as Language
  return NAMES[folded] ?? null
}

// The courses in the given language first; the order inside each group is kept.
export function languageFirst<T extends { language: Language }>(items: readonly T[], language: Language): T[] {
  return [...items.filter((item) => item.language === language), ...items.filter((item) => item.language !== language)]
}
