import type { Language } from '@chess-openings/domain'

// Moves written in algebraic notation in the letters of a language (pt R D T B C, en K Q R B N,
// es R D T A C; pawns by their square), read out in plain words for students who do not know the
// notation yet. The lesson content stays in notation; this runs only when the text is shown.

type Piece = 'king' | 'queen' | 'rook' | 'bishop' | 'knight'

interface ParsedMove {
  castle?: 'short' | 'long'
  piece?: Piece
  from?: string
  capture: boolean
  to?: string
  promotion?: Piece
  check?: '+' | '#'
}

interface Wording {
  // The letter of each piece in this language's notation.
  letters: Record<Piece, string>
  names: Record<Piece, string>
  // Words that name a piece by its square right after them: "o Cf3", "the Nf3", "el Cf3".
  determiners: Set<string>
  describe: (move: ParsedMove, name: (piece: Piece) => string) => string
  // "o Cf3" → "cavalo de f3": the piece standing on the square, not the move to it.
  standing: (pieceName: string, square: string) => string
}

const ordinal = (rank: string) => `${rank}${rank === '1' ? 'st' : rank === '2' ? 'nd' : rank === '3' ? 'rd' : 'th'}`

const isRank = (from: string) => /^[1-8]$/.test(from)
const isFile = (from: string) => /^[a-h]$/.test(from)

function checkSuffix(move: ParsedMove, check: string, mate: string): string {
  if (move.check === '+') return `, ${check}`
  if (move.check === '#') return `, ${mate}`
  return ''
}

const WORDING: Record<Language, Wording> = {
  pt: {
    letters: { king: 'R', queen: 'D', rook: 'T', bishop: 'B', knight: 'C' },
    names: { king: 'rei', queen: 'dama', rook: 'torre', bishop: 'bispo', knight: 'cavalo' },
    determiners: new Set([
      'o', 'a', 'os', 'as', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'ao', 'à', 'pelo', 'pela',
      'um', 'uma', 'nosso', 'nossa', 'seu', 'sua', 'meu', 'minha', 'teu', 'tua', 'este', 'esta', 'esse',
      'essa', 'aquele', 'aquela', 'outro', 'outra',
    ]),
    describe(move, name) {
      let text: string
      if (move.castle) {
        text = move.castle === 'short' ? 'roque pequeno' : 'roque grande'
      } else if (move.piece) {
        const from = move.from ? (isRank(move.from) ? ` da fileira ${move.from}` : ` de ${move.from}`) : ''
        text = `${name(move.piece)}${from}${move.capture ? ' toma em ' : ' para '}${move.to}`
      } else {
        text = move.capture ? `peão de ${move.from} toma em ${move.to}` : `peão para ${move.to}`
      }
      if (move.promotion) text += ` e vira ${name(move.promotion)}`
      return text + checkSuffix(move, 'com xeque', 'xeque-mate')
    },
    standing: (piece, square) => `${piece} de ${square}`,
  },
  en: {
    letters: { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N' },
    names: { king: 'king', queen: 'queen', rook: 'rook', bishop: 'bishop', knight: 'knight' },
    determiners: new Set([
      'the', 'a', 'an', 'our', 'your', 'his', 'her', 'their', 'my', 'this', 'that', "white's", "black's",
    ]),
    describe(move, name) {
      let text: string
      if (move.castle) {
        text = move.castle === 'short' ? 'castles short' : 'castles long'
      } else if (move.piece) {
        let from = ''
        if (move.from) {
          if (isRank(move.from)) from = ` from the ${ordinal(move.from)} rank`
          else if (isFile(move.from)) from = ` from the ${move.from}-file`
          else from = ` from ${move.from}`
        }
        text = `${name(move.piece)}${from}${move.capture ? ' takes on ' : ' to '}${move.to}`
      } else {
        text = move.capture ? `${move.from}-pawn takes on ${move.to}` : `pawn to ${move.to}`
      }
      if (move.promotion) text += ` and promotes to a ${name(move.promotion)}`
      return text + checkSuffix(move, 'check', 'checkmate')
    },
    standing: (piece, square) => `${piece} on ${square}`,
  },
  es: {
    letters: { king: 'R', queen: 'D', rook: 'T', bishop: 'A', knight: 'C' },
    names: { king: 'rey', queen: 'dama', rook: 'torre', bishop: 'alfil', knight: 'caballo' },
    determiners: new Set([
      'el', 'la', 'los', 'las', 'del', 'al', 'un', 'una', 'su', 'sus', 'nuestro', 'nuestra', 'este', 'esta',
      'ese', 'esa', 'aquel', 'aquella', 'otro', 'otra',
    ]),
    describe(move, name) {
      let text: string
      if (move.castle) {
        text = move.castle === 'short' ? 'enroque corto' : 'enroque largo'
      } else if (move.piece) {
        let from = ''
        if (move.from) {
          if (isRank(move.from)) from = ` de la fila ${move.from}`
          else if (isFile(move.from)) from = ` de la columna ${move.from}`
          else from = ` de ${move.from}`
        }
        text = `${name(move.piece)}${from}${move.capture ? ' toma en ' : ' a '}${move.to}`
      } else {
        text = move.capture ? `peón de ${move.from} toma en ${move.to}` : `peón a ${move.to}`
      }
      if (move.promotion) text += ` y corona ${name(move.promotion)}`
      return text + checkSuffix(move, 'con jaque', 'jaque mate')
    },
    standing: (piece, square) => `${piece} de ${square}`,
  },
}

const ENGLISH_LETTERS = WORDING.en.letters

interface Grammar {
  wording: Wording
  pieceOf: Map<string, Piece>
  moveInText: RegExp
  wholeSan: RegExp
  parse: RegExp
}

function buildGrammar(language: Language): Grammar {
  const wording = WORDING[language]
  const pieceOf = new Map<string, Piece>(
    (Object.entries(wording.letters) as [Piece, string][]).map(([piece, letter]) => [letter, piece]),
  )
  const all = Object.values(wording.letters).join('')
  const promo = [wording.letters.queen, wording.letters.rook, wording.letters.bishop, wording.letters.knight].join('')
  const castle = 'O-O-O|O-O'
  const pieceMove = `[${all}](?:[a-h][1-8]|[a-h]|[1-8])?x?[a-h][1-8]`
  const pawnCapture = `[a-h]x[a-h][1-8](?:=[${promo}])?`
  const pawnMove = `[a-h][1-8](?:=[${promo}])?`
  const san = `(?:${castle}|${pieceMove}|${pawnCapture}|${pawnMove})[+#]?`
  return {
    wording,
    pieceOf,
    // An optional move number ("4.", "4...", "4. ") or a bare ellipsis ("...c5"), then the move.
    // The lookarounds keep words ("Dama", "Be") and longer numbers ("1600") out.
    moveInText: new RegExp(
      `(?<![\\p{L}\\p{N}])(?:(\\d{1,3})(\\.{3}|\\.)\\s?|(\\.{3}))?(${san})(?![\\p{L}\\p{N}])`,
      'gu',
    ),
    wholeSan: new RegExp(`^${san}$`),
    parse: new RegExp(`^(?:(O-O-O|O-O)|([${all}])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([${promo}]))?)([+#])?$`),
  }
}

const GRAMMARS: Record<Language, Grammar> = { pt: buildGrammar('pt'), en: buildGrammar('en'), es: buildGrammar('es') }

function parse(san: string, grammar: Grammar): ParsedMove | null {
  const m = grammar.parse.exec(san)
  if (!m) return null
  const [, castle, piece, from, capture, to, promotion, check] = m
  return {
    castle: castle ? (castle === 'O-O' ? 'short' : 'long') : undefined,
    piece: piece ? grammar.pieceOf.get(piece) : undefined,
    from: from || undefined,
    capture: Boolean(capture),
    to,
    promotion: promotion ? grammar.pieceOf.get(promotion) : undefined,
    check: check as ParsedMove['check'],
  }
}

function describe(move: ParsedMove, wording: Wording): string {
  return wording.describe(move, (piece) => wording.names[piece])
}

function previousWord(before: string): string | null {
  const m = /([\p{L}]+(?:['’][\p{L}]+)?)\s+$/u.exec(before)
  return m ? m[1].toLowerCase().replace('’', "'") : null
}

function startsSentence(before: string): boolean {
  const trimmed = before.trimEnd()
  return trimmed === '' || /[.!?]$/.test(trimmed)
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// Rewrites every move found in free text. A bare square ("controla d5", "o e4") stays as it is:
// without a move number it reads as a square, not a move.
export function toWords(text: string, language: Language): string {
  const grammar = GRAMMARS[language]
  const { wording } = grammar
  let whiteMoveEnd: number | null = null
  return text.replace(
    grammar.moveInText,
    (match: string, number: string | undefined, dots: string | undefined, ellipsis: string | undefined, san: string, offset: number) => {
      const move = parse(san, grammar)
      if (!move) return match
      const before = text.slice(0, offset)
      const prefixed = Boolean(number || ellipsis)
      const isBarePawnMove = !move.castle && !move.piece && !move.capture && !move.promotion
      // "3.d3 d5": right after a numbered White move, a bare square is Black's reply.
      const answersWhiteMove = whiteMoveEnd !== null && /^\s+$/.test(text.slice(whiteMoveEnd, offset))
      whiteMoveEnd = dots === '.' ? offset + match.length : null

      if (!prefixed && isBarePawnMove && !answersWhiteMove) return match

      // "o Cf3": the piece standing on f3, not the move to it.
      const word = previousWord(before)
      if (!prefixed && move.piece && !move.from && !move.capture && !move.check && word && wording.determiners.has(word)) {
        return wording.standing(wording.names[move.piece], move.to as string)
      }

      const words = describe(move, wording)
      if (number) return `${number}${dots} ${words}`
      if (ellipsis) return `... ${words}`
      return startsSentence(before) ? capitalize(words) : words
    },
  )
}

// One move on its own (a list of moves, a hint): pawn moves are read too, since there is no
// sentence around to make them look like squares.
export function sanToWords(san: string, language: Language): string {
  const grammar = GRAMMARS[language]
  if (!grammar.wholeSan.test(san)) return san
  const move = parse(san, grammar)
  return move ? describe(move, grammar.wording) : san
}

const FROM_ENGLISH: Record<Language, Map<string, string>> = {
  pt: letterMap('pt'),
  en: letterMap('en'),
  es: letterMap('es'),
}

function letterMap(language: Language): Map<string, string> {
  const target = WORDING[language].letters
  return new Map((Object.keys(ENGLISH_LETTERS) as Piece[]).map((piece) => [ENGLISH_LETTERS[piece], target[piece]]))
}

// The moves stored with the lines come from chess.js in English SAN (N, B, R, Q, K); the lessons
// and the screen use the letters of the course language.
export function sanToLanguage(san: string, language: Language): string {
  if (language === 'en') return san
  const letters = FROM_ENGLISH[language]
  return san
    .replace(/^[KQRBN]/, (letter) => letters.get(letter) ?? letter)
    .replace(/=([QRBN])/, (_, letter: string) => `=${letters.get(letter) ?? letter}`)
}

// A line made only of moves in English SAN ("1.c4 Nf6 2.g3"), as the API builds it from the
// stored moves. Only for such lines: free text would have its letters changed ("R" is rei in pt).
export function lineToLanguage(line: string, language: Language): string {
  return line
    .split(/(\s+)/)
    .map((token) =>
      token.replace(/^(\d+\.(?:\.\.)?)?(.+)$/, (_, number: string | undefined, san: string) => `${number ?? ''}${sanToLanguage(san, language)}`),
    )
    .join('')
}

// R = rei, D = dama, T = torre, B = bispo, C = cavalo: the letters of the branch labels.
const FROM_PORTUGUESE: Record<string, string> = { R: 'K', D: 'Q', T: 'R', B: 'B', C: 'N' }

// A branch label ("4...Cc6", "2.Re2"), which the importer always writes in Portuguese notation
// (domain LessonBranch), in the letters of the course: "4...Nc6" in English, "6...Ag4" in Spanish.
export function branchToLanguage(label: string, language: Language): string {
  if (language === 'pt') return label
  const match = /^(\d+\.(?:\.\.)?)(.+)$/.exec(label.trim())
  if (!match) return label
  const san = match[2]
    .replace(/^[RDTBC]/, (letter) => FROM_PORTUGUESE[letter])
    .replace(/=([DTBC])/, (_, letter: string) => `=${FROM_PORTUGUESE[letter]}`)
  return `${match[1]}${sanToLanguage(san, language)}`
}
