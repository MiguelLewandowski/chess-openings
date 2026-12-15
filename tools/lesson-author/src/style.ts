// Style checks the verifier can make without understanding Portuguese: a course where every
// comment quotes an amateur percentage, or repeats the same stock phrase, reads like a bot
// reading a spreadsheet (audit of 14/12/2026, C10); a lesson titled "2...d6" reads like a
// PGN header instead of telling the idea (C11).

export const MAX_PERCENT_COMMENTS = 1 // per lesson
export const PHRASE_WORDS = 4
export const MAX_PHRASE_REPEATS = 2 // the same 4-word phrase in at most 2 comments of a chapter

const PERCENT = /\d+(?:[.,]\d+)?\s?%/

export function percentComments(texts: string[]): string[] {
  return texts.filter((t) => PERCENT.test(t))
}

// "o peão de e5" five times in a chapter is the subject, not a crutch: phrases that name a
// piece or a square are about the board and do not count.
const BOARD_WORD = /^(?:[a-h][1-8]|.*\d.*|pe[aã]o|pe[oõ]es|cavalos?|bispos?|torres?|damas?|reis?|pawns?|knights?|bishops?|rooks?|queens?|kings?)$/
function isBoardWord(word: string): boolean {
  return BOARD_WORD.test(word)
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\d\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

// Counts each phrase once per comment, so a long comment cannot fail alone.
export function repeatedPhrases(texts: string[], max = MAX_PHRASE_REPEATS, size = PHRASE_WORDS): { phrase: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const text of texts) {
    const w = words(text)
    const seen = new Set<string>()
    for (let i = 0; i + size <= w.length; i++) {
      const gram = w.slice(i, i + size)
      if (!gram.some(isBoardWord)) seen.add(gram.join(' '))
    }
    for (const phrase of seen) counts.set(phrase, (counts.get(phrase) ?? 0) + 1)
  }
  const over = [...counts].filter(([, count]) => count > max).map(([phrase, count]) => ({ phrase, count }))
  // "as brancas seguem um" and "brancas seguem um pouco" are the same crutch: keep the first.
  const kept: { phrase: string; count: number }[] = []
  for (const item of over.sort((a, b) => b.count - a.count)) {
    if (!kept.some((k) => overlaps(k, item))) kept.push(item)
  }
  return kept
}

// Windows of one longer sentence share words and the same count.
function overlaps(a: { phrase: string; count: number }, b: { phrase: string; count: number }): boolean {
  if (a.count !== b.count) return false
  const wa = new Set(a.phrase.split(' '))
  return b.phrase.split(' ').filter((w) => wa.has(w)).length >= 2
}

// "2...d6", "3.Bc4 Cf6", "3...h6!?" — only move numbers and moves, Portuguese or English.
const MOVE = /^(?:\d+\s*(?:\.\.\.|\.|…)\s*)?(?:O-O-O|O-O|[KQRBNRDTC]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBNDTC])?)[+#]?[!?]*$/

// "Lição | parte" names a chapter of a lesson: the lesson's own name is what the index shows.
export function isMoveOnlyTitle(title: string): boolean {
  const tokens = (title.split('|')[0] ?? '').split(/[\s,;:]+/).filter(Boolean)
  return tokens.length > 0 && tokens.every((t) => MOVE.test(t) || /^\d+\s*(?:\.\.\.|\.|…)$/.test(t))
}

export function styleProblems(comments: string[], title?: string): string[] {
  const problems: string[] = []
  const withPercent = percentComments(comments)
  if (withPercent.length > MAX_PERCENT_COMMENTS) {
    problems.push(
      `${withPercent.length} comentários citam percentual de partidas (máximo ${MAX_PERCENT_COMMENTS} por lição): deixe só o mais marcante e explique os outros lances pela ideia, sem estatística`,
    )
  }
  for (const { phrase, count } of repeatedPhrases(comments)) {
    problems.push(`a expressão "${phrase}" aparece em ${count} comentários (máximo ${MAX_PHRASE_REPEATS}): varie a frase ou corte onde ela não acrescenta`)
  }
  if (title !== undefined && isMoveOnlyTitle(title)) {
    problems.push(`o título "${title}" é só um lance: diga a ideia da lição (ex.: "A estrutura Carlsbad"); o lance pode vir junto, não sozinho`)
  }
  return problems
}
