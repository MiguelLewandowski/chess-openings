import type { Language } from '../entities/Language'

// A glossary per course language, with the same ids in all of them.
export type GlossaryLocale = Language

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
