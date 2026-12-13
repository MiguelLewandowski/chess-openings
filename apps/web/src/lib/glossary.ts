import {
  GLOSSARY,
  LANGUAGES,
  segmentByGlossary,
  type GlossarySegment,
  type GlossaryTerm,
  type Language,
} from '@chess-openings/domain'

const BY_ID = new Map<Language, Map<string, GlossaryTerm>>(
  LANGUAGES.map((language) => [language, new Map(GLOSSARY[language].map((term) => [term.id, term]))]),
)

// The terms of the language the text is written in: a course comment uses the course language.
export function glossarySegments(text: string, language: Language): GlossarySegment[] {
  return segmentByGlossary(text, GLOSSARY[language])
}

export function glossaryTerm(id: string, language: Language): GlossaryTerm | undefined {
  return BY_ID.get(language)?.get(id)
}

interface Rect {
  top: number
  bottom: number
  left: number
  right: number
}

const GAP = 6
const MARGIN = 8

// Where the hint card goes, in viewport coordinates (it is `position: fixed`, so a card inside an
// `overflow: hidden` panel is never cut). Above the term by default, where a finger on a phone
// does not cover it; below when there is no room above; always inside the screen sideways.
export function placeTip(
  anchor: Rect,
  tip: { width: number; height: number },
  viewport: { width: number; height: number },
): { top: number; left: number; side: 'above' | 'below' } {
  const above = anchor.top - GAP - tip.height
  const side = above >= MARGIN ? 'above' : 'below'
  const top = side === 'above' ? above : anchor.bottom + GAP
  const centered = (anchor.left + anchor.right) / 2 - tip.width / 2
  const left = Math.min(Math.max(centered, MARGIN), viewport.width - MARGIN - tip.width)
  return { top, left, side }
}
