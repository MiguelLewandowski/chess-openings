import type { GlossaryTerm } from './GlossaryTerm'

export type GlossarySegment = { kind: 'text'; text: string } | { kind: 'term'; text: string; termId: string }

interface Pattern {
  folded: string
  // null for a blocker: the phrase is consumed as plain text.
  termId: string | null
}

// Lowercase, no accents, hyphens read as spaces. Folds one UTF-16 unit at a time, so the folded
// text has the same length as the original and an index means the same place in both.
function foldUnit(unit: string): string {
  if (unit === '-' || /\s/u.test(unit)) return ' '
  const folded = unit.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return folded.length === 1 ? folded : unit
}

const fold = (text: string) => text.split('').map(foldUnit).join('')

const isWordChar = (unit: string | undefined) => unit !== undefined && /[\p{L}\p{N}]/u.test(unit)

function buildPatterns(terms: GlossaryTerm[]): Pattern[] {
  const patterns: Pattern[] = []
  for (const term of terms) {
    for (const form of term.forms) patterns.push({ folded: fold(form), termId: term.id })
    for (const blocker of term.blockers ?? []) patterns.push({ folded: fold(blocker), termId: null })
  }
  // Longest first, so "coluna semiaberta" wins over "coluna" at the same place.
  return patterns.sort((a, b) => b.folded.length - a.folded.length)
}

// "Plano:", "Ideia:", "Armadilha:" opening a comment (or one of its lines) name the section:
// the word is a heading there, not something to explain.
function isSectionLabel(text: string, start: number, end: number): boolean {
  if (text[end] !== ':') return false
  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  return text.slice(lineStart, start).trim() === ''
}

// Splits a comment into plain text and glossary terms. A term matches whole words only, ignoring
// case and accents; the longest match wins; and only its first occurrence is marked, so a comment
// that says "centro" three times shows one hint, not three. A move in notation ("Tc1", "Cxd5")
// is one word, so no term can match inside it.
export function segmentByGlossary(input: string, terms: GlossaryTerm[]): GlossarySegment[] {
  // Composed accents, so "é" is one unit like in the forms.
  const text = input.normalize('NFC')
  const folded = fold(text)
  const patterns = buildPatterns(terms)
  const shown = new Set<string>()
  const segments: GlossarySegment[] = []
  let plainStart = 0

  const flushPlain = (end: number) => {
    if (end > plainStart) segments.push({ kind: 'text', text: text.slice(plainStart, end) })
  }

  let i = 0
  while (i < text.length) {
    const startsWord = isWordChar(text[i]) && !isWordChar(text[i - 1])
    const match = startsWord
      ? patterns.find((p) => folded.startsWith(p.folded, i) && !isWordChar(text[i + p.folded.length]))
      : undefined
    if (!match) {
      i++
      continue
    }
    const end = i + match.folded.length
    if (match.termId && !shown.has(match.termId) && !isSectionLabel(text, i, end)) {
      shown.add(match.termId)
      flushPlain(i)
      segments.push({ kind: 'term', text: text.slice(i, end), termId: match.termId })
      plainStart = end
    }
    i = end
  }
  flushPlain(text.length)
  return segments
}
