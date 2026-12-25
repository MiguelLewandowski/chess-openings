import { segmentByGlossary, type GlossarySegment, type GlossaryTerm, type Language } from '@chess-openings/domain'
import { late, type Late } from './late'

const withIndex = (terms: GlossaryTerm[]) => ({ terms, byId: new Map(terms.map((term) => [term.id, term])) })

// One file per language, asked for when the first comment in it shows up: the three together weigh
// more than the lesson that uses them. Without its glossary a comment is plain text.
export const GLOSSARY: Record<Language, Late<ReturnType<typeof withIndex>>> = {
  pt: late(() => import('@chess-openings/domain/glossary/glossary.pt').then((file) => withIndex(file.GLOSSARY_PT))),
  en: late(() => import('@chess-openings/domain/glossary/glossary.en').then((file) => withIndex(file.GLOSSARY_EN))),
  es: late(() => import('@chess-openings/domain/glossary/glossary.es').then((file) => withIndex(file.GLOSSARY_ES))),
}

// The whole text as one segment, with the accents composed as segmentByGlossary leaves them.
export const plain = (text: string): GlossarySegment => ({ kind: 'text', text: text.normalize('NFC') })

// The terms of the language the text is written in: a course comment uses the course language.
// Until its glossary arrives, the whole text is one plain segment.
export function glossarySegments(text: string, language: Language): GlossarySegment[] {
  const glossary = GLOSSARY[language].current()
  return glossary ? segmentByGlossary(text, glossary.terms) : [plain(text)]
}

export function glossaryTerm(id: string, language: Language): GlossaryTerm | undefined {
  return GLOSSARY[language].current()?.byId.get(id)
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
