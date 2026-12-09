// Moves written in Portuguese algebraic notation (R, D, T, B, C; pawns by their square), read
// out in plain Portuguese for students who do not know the notation yet. The lesson content
// stays in notation; this runs only when the text is shown.

const PIECE_NAMES: Record<string, string> = {
  R: 'rei',
  D: 'dama',
  T: 'torre',
  B: 'bispo',
  C: 'cavalo',
}

const ENGLISH_TO_PORTUGUESE: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'B', N: 'C' }

// Words that name a piece by its square right after them: "o Cf3", "do Bc4", "nosso Cf6".
const DETERMINERS = new Set([
  'o', 'a', 'os', 'as', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'ao', 'à', 'pelo', 'pela',
  'um', 'uma', 'nosso', 'nossa', 'seu', 'sua', 'meu', 'minha', 'teu', 'tua', 'este', 'esta', 'esse',
  'essa', 'aquele', 'aquela', 'outro', 'outra',
])

const CASTLE = 'O-O-O|O-O'
const PIECE_MOVE = '[RDTBC](?:[a-h][1-8]|[a-h]|[1-8])?x?[a-h][1-8]'
const PAWN_CAPTURE = '[a-h]x[a-h][1-8](?:=[DTBC])?'
const PAWN_MOVE = '[a-h][1-8](?:=[DTBC])?'
const SAN = `(?:${CASTLE}|${PIECE_MOVE}|${PAWN_CAPTURE}|${PAWN_MOVE})[+#]?`

// An optional move number ("4.", "4...", "4. ") or a bare ellipsis ("...c5"), then the move.
// The lookarounds keep words ("Dama", "Bom") and longer numbers ("1600") out.
const MOVE_IN_TEXT = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:(\\d{1,3})(\\.{3}|\\.)\\s?|(\\.{3}))?(${SAN})(?![\\p{L}\\p{N}])`,
  'gu',
)
const WHOLE_SAN = new RegExp(`^${SAN}$`)

interface ParsedMove {
  castle?: 'short' | 'long'
  piece?: string
  from?: string
  capture: boolean
  to?: string
  promotion?: string
  check?: '+' | '#'
}

const PARSE = /^(?:(O-O-O|O-O)|([RDTBC])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([DTBC]))?)([+#])?$/

function parse(san: string): ParsedMove | null {
  const m = PARSE.exec(san)
  if (!m) return null
  const [, castle, piece, from, capture, to, promotion, check] = m
  return {
    castle: castle ? (castle === 'O-O' ? 'short' : 'long') : undefined,
    piece,
    from: from || undefined,
    capture: Boolean(capture),
    to,
    promotion,
    check: check as ParsedMove['check'],
  }
}

function origin(from: string): string {
  if (/^[1-8]$/.test(from)) return ` da fileira ${from}`
  return ` de ${from}`
}

function describe(move: ParsedMove): string {
  let text: string
  if (move.castle) {
    text = move.castle === 'short' ? 'roque pequeno' : 'roque grande'
  } else if (move.piece) {
    const from = move.from ? origin(move.from) : ''
    text = `${PIECE_NAMES[move.piece]}${from}${move.capture ? ' toma em ' : ' para '}${move.to}`
  } else {
    text = move.capture ? `peão de ${move.from} toma em ${move.to}` : `peão para ${move.to}`
  }
  if (move.promotion) text += ` e vira ${PIECE_NAMES[move.promotion]}`
  if (move.check === '+') text += ', com xeque'
  if (move.check === '#') text += ', xeque-mate'
  return text
}

function previousWord(before: string): string | null {
  const m = /([\p{L}]+)\s+$/u.exec(before)
  return m ? m[1].toLowerCase() : null
}

function startsSentence(before: string): boolean {
  const trimmed = before.trimEnd()
  return trimmed === '' || /[.!?]$/.test(trimmed)
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// Rewrites every move found in free text. A bare square ("controla d5", "o e4") stays as it is:
// without a move number it reads as a square, not a move.
export function toWords(text: string): string {
  let whiteMoveEnd: number | null = null
  return text.replace(
    MOVE_IN_TEXT,
    (match: string, number: string | undefined, dots: string | undefined, ellipsis: string | undefined, san: string, offset: number) => {
      const move = parse(san)
      if (!move) return match
      const before = text.slice(0, offset)
      const prefixed = Boolean(number || ellipsis)
      const isPiece = Boolean(move.piece)
      const isBarePawnMove = !move.castle && !isPiece && !move.capture && !move.promotion
      // "3.d3 d5": right after a numbered White move, a bare square is Black's reply.
      const answersWhiteMove = whiteMoveEnd !== null && /^\s+$/.test(text.slice(whiteMoveEnd, offset))
      whiteMoveEnd = dots === '.' ? offset + match.length : null

      if (!prefixed && isBarePawnMove && !answersWhiteMove) return match

      // "o Cf3": the piece standing on f3, not the move to it.
      const word = previousWord(before)
      if (!prefixed && isPiece && !move.from && !move.capture && !move.check && word && DETERMINERS.has(word)) {
        return `${PIECE_NAMES[move.piece as string]} de ${move.to}`
      }

      const words = describe(move)
      if (number) return `${number}${dots} ${words}`
      if (ellipsis) return `... ${words}`
      return startsSentence(before) ? capitalize(words) : words
    },
  )
}

// One move on its own (a list of moves, a hint): pawn moves are read too, since there is no
// sentence around to make them look like squares.
export function sanToWords(san: string): string {
  if (!WHOLE_SAN.test(san)) return san
  const move = parse(san)
  return move ? describe(move) : san
}

// The moves stored with the lines come from chess.js in English SAN (N, B, R, Q, K); the lessons
// and the screen use the Portuguese letters.
export function sanToPortuguese(san: string): string {
  return san
    .replace(/^[KQRBN]/, (letter) => ENGLISH_TO_PORTUGUESE[letter])
    .replace(/=([QRBN])/, (_, letter: string) => `=${ENGLISH_TO_PORTUGUESE[letter]}`)
}

// A line made only of moves in English SAN ("1.c4 Nf6 2.g3"), as the API builds it from the
// stored moves. Only for such lines: free text in Portuguese would have its "R" (rei) changed.
export function lineToPortuguese(line: string): string {
  return line
    .split(/(\s+)/)
    .map((token) => token.replace(/^(\d+\.(?:\.\.)?)?(.+)$/, (_, number: string | undefined, san: string) => `${number ?? ''}${sanToPortuguese(san)}`))
    .join('')
}
