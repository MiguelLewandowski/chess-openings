// The squares a lesson comment talks about ("o peão de d5", "Cf3", "3...Bd6", "a coluna h"), so the
// board can show them while the comment is read, as Chessable and Lichess studies do with the moves
// of their text. Pure text reading: the board and the text decide how to show them.

export type MentionKind = 'square' | 'file'

export interface SquareMention {
  // Offsets in the text of what gets marked: the whole move ("Bxf7+"), the square ("e4") or the
  // file's name ("coluna h"), never the move number before it.
  start: number
  end: number
  kind: MentionKind
  squares: string[]
}

export type SquareSegment =
  | { kind: 'text'; text: string }
  | { kind: 'mention'; text: string; mention: MentionKind; squares: string[] }

// Piece letters of the three course languages: en K Q R B N, pt R D T B C, es R D T A C.
const PIECE = '[KQRBNDTCA]'
// A move or a square on its own. The lookarounds keep squares glued to letters or digits out
// ("h3ll", "pa1", "1e4", "e2e4"); a dot before is fine, so "3...Bd6" and "7.axb5" are read.
const MOVE = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${PIECE}(?:[a-h][1-8]|[a-h]|[1-8])?x?|[a-h]x)?([a-h][1-8])(?:=${PIECE})?[+#]?(?![\\p{L}\\p{N}_])`,
  'gu',
)
// "a coluna d", "la columna d", "the d-file". "a" and "e" are also words in Portuguese and
// Spanish ("abre a coluna e domina"): those two only count when the text makes it a file.
const FILE_WORD = /(?<![\p{L}\p{N}])(?:coluna|columna)\s+([a-h])(?![\p{L}\p{N}])/giu
const FILE_EN = /(?<![\p{L}\p{N}])([a-h])-file(?![\p{L}\p{N}])/gu
const AMBIGUOUS_FILES = new Set(['a', 'e'])
// After "coluna e": the sentence stops, or the file is described ("fica semiaberta").
const NAMES_FILE_AFTER =
  /^(?:\s*(?:$|[.,;:!?)\]…»”"'])|\s+(?:(?:fica|ficam|ficou|ficaram|está|estão|continua|queda|sigue)\s+)?(?:semiaberta|aberta|fechada|livre|semiabierta|abierta|cerrada)(?![\p{L}\p{N}]))/iu
// Before it: "o peão da coluna a", "los peones de la columna e".
const NAMES_FILE_BEFORE = /(?:peão|peões|peón|peones)\s+(?:da|de\s+la)\s+$/iu
// Ranks are left out on purpose: "a 7ª fileira" is the seventh of the side that is speaking
// (rank 2 for Black), which a text alone cannot tell.

// The PGN's own drawing commands ([%cal Gc4f7], [%csl Rh7]) are not words of the comment.
const DRAWING = /\[%[^\]]*\]/g

const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8']

export function findSquareMentions(text: string): SquareMention[] {
  const hidden = text.replace(DRAWING, (block) => ' '.repeat(block.length))
  const mentions: SquareMention[] = []

  for (const match of hidden.matchAll(MOVE)) {
    const start = match.index ?? 0
    mentions.push({ start, end: start + match[0].length, kind: 'square', squares: [match[1]] })
  }

  for (const match of hidden.matchAll(FILE_WORD)) {
    const letter = match[1].toLowerCase()
    const start = match.index ?? 0
    const end = start + match[0].length
    if (match[1] !== letter) continue
    const named = NAMES_FILE_AFTER.test(hidden.slice(end)) || NAMES_FILE_BEFORE.test(hidden.slice(0, start))
    if (AMBIGUOUS_FILES.has(letter) && !named) continue
    mentions.push({ start, end, kind: 'file', squares: RANKS.map((rank) => `${letter}${rank}`) })
  }

  for (const match of hidden.matchAll(FILE_EN)) {
    const start = match.index ?? 0
    mentions.push({ start, end: start + match[0].length, kind: 'file', squares: RANKS.map((rank) => `${match[1]}${rank}`) })
  }

  return mentions.sort((a, b) => a.start - b.start)
}

// The text cut around its mentions; joining the segments' text gives the text back.
export function splitBySquares(text: string): SquareSegment[] {
  const segments: SquareSegment[] = []
  let at = 0
  for (const mention of findSquareMentions(text)) {
    if (mention.start < at) continue
    if (mention.start > at) segments.push({ kind: 'text', text: text.slice(at, mention.start) })
    segments.push({ kind: 'mention', text: text.slice(mention.start, mention.end), mention: mention.kind, squares: mention.squares })
    at = mention.end
  }
  if (at < text.length || segments.length === 0) segments.push({ kind: 'text', text: text.slice(at) })
  return segments
}

interface HighlightInput {
  mentions: Pick<SquareMention, 'kind' | 'squares'>[]
  // Squares the lesson's author already circled ([%csl]): they keep the author's mark alone.
  circled?: string[]
  // What the student points at in the text, drawn stronger.
  focused?: string[] | null
}

// The board's square classes (chessground `highlight.custom`): a cited square is framed, a cited
// file lightly tinted, and the one pointed at in the text reinforced.
export function commentHighlights({ mentions, circled = [], focused = null }: HighlightInput): Map<string, string> {
  const base = new Map<string, string>()
  const skip = new Set(circled)
  for (const mention of mentions) {
    for (const square of mention.squares) {
      if (mention.kind === 'file' && !base.has(square)) base.set(square, 'comment-line')
      if (mention.kind === 'square' && !skip.has(square)) base.set(square, 'comment-mark')
    }
  }
  for (const square of skip) if (base.get(square) === 'comment-mark') base.delete(square)

  const classes = new Map<string, string>()
  for (const [square, klass] of base) classes.set(square, klass)
  for (const square of focused ?? []) {
    const klass = classes.get(square)
    classes.set(square, klass ? `${klass} comment-focus` : 'comment-focus')
  }
  return classes
}
