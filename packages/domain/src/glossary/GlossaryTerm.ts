// The languages a glossary can be written in. Only Portuguese has content today; the others are
// here so the ids and the shape do not change when they are translated.
export type GlossaryLocale = 'pt' | 'es' | 'en'

// One chess concept explained in plain words, as a club coach would.
export interface GlossaryTerm {
  // Same id in every language, so a translation is a new list with the same ids.
  id: string
  // The name shown at the top of the hint.
  term: string
  // Every way the concept is written in a comment: plural, gender, with or without a hyphen.
  // Case and accents do not matter.
  forms: string[]
  // Everyday phrases that contain a form but do not mean the concept ("ao mesmo tempo").
  blockers?: string[]
  // One or two sentences.
  definition: string
}
