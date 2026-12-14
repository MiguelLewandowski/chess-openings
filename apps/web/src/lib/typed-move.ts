import { Chess, type Move, type PieceSymbol } from 'chess.js'
import type { Language } from '@chess-openings/domain'
import { sanToLanguage } from './notation-words'
import type { CoachLine } from './coach-message'
import type { GameStatus } from '@/store/GameStore'

// A move typed on the keyboard (the practice's way to play without a mouse, as Lichess's
// "keyboard move" input): SAN in the letters of any of the three languages, or coordinates.

export type Promotion = 'q' | 'r' | 'b' | 'n'

export interface TypedMove {
  from: string
  to: string
  promotion?: Promotion
}

export type TypedMoveError = 'empty' | 'unknown' | 'illegal' | 'ambiguous'

export type TypedMoveResult = { ok: true; move: TypedMove } | { ok: false; reason: TypedMoveError }

const LANGUAGES: Language[] = ['pt', 'en', 'es']

// The promotion piece after a pair of squares, in any language's letter. "r" is the rook's
// letter in English; no language promotes to a king, so it cannot mean the Portuguese "rei".
const PROMOTION_LETTER: Record<string, Promotion> = { q: 'q', d: 'q', r: 'r', t: 'r', b: 'b', a: 'b', n: 'n', c: 'n' }

const COORDINATES = /^([a-h][1-8])[-x]?([a-h][1-8])=?([qrbndtca])?$/i
const MOVE_SHAPED = /^([KQRBNDTCA]?[a-h]?[1-8]?[a-h][1-8][QRBNDTCA]?|O{2,3}|[a-h][1-8][a-h][1-8][QRBNDTCA]?)$/i

// What the student may add or leave out without changing the move: spaces, check and
// annotation marks, the capture sign, the "=" of a promotion, dashes, castling with zeros.
function clean(input: string): string {
  return input.replace(/\s+/g, '').replace(/[+#!?]+$/, '').replace(/0/g, 'O')
}

function key(text: string): string {
  return text.replace(/[x:=+#-]/g, '')
}

function toTypedMove(move: Move): TypedMove {
  return move.promotion ? { from: move.from, to: move.to, promotion: move.promotion as Promotion } : { from: move.from, to: move.to }
}

// Every way a move is written in `language`: its SAN and, for a promotion to a queen, the SAN
// without the piece (the board promotes to a queen too).
function spellings(move: Move, language: Language): string[] {
  const san = key(sanToLanguage(move.san, language))
  if (move.promotion !== 'q') return [san]
  return [san, san.replace(/[A-Z]$/, '')]
}

// The move without the square or file that tells two pieces apart ("Nbd2" → "Nd2").
function looseSpelling(move: Move, language: Language): string | null {
  if (move.piece === 'p' || move.piece === 'k') return null
  return `${sanToLanguage(move.san, language)[0]}${move.to}`
}

function uniqueMoves(moves: Move[]): Move[] {
  return [...new Map(moves.map((m) => [m.lan, m])).values()]
}

// `languages`: the course's language first. "R" is the king in Portuguese and Spanish and the
// rook in English; when both readings are legal, the first language decides.
export function parseTypedMove(input: string, fen: string, languages: Language[]): TypedMoveResult {
  const typed = clean(input)
  if (!typed) return { ok: false, reason: 'empty' }

  let legal: Move[]
  try {
    legal = new Chess(fen).moves({ verbose: true })
  } catch {
    legal = []
  }

  const coordinates = COORDINATES.exec(typed)
  if (coordinates) {
    const [, from, to, letter] = coordinates
    const candidates = legal.filter((m) => m.from === from.toLowerCase() && m.to === to.toLowerCase())
    if (candidates.length === 0) return { ok: false, reason: 'illegal' }
    const promotion = letter ? PROMOTION_LETTER[letter.toLowerCase()] : 'q'
    const move = candidates.find((m) => !m.promotion || m.promotion === promotion)
    return move ? { ok: true, move: toTypedMove(move) } : { ok: false, reason: 'illegal' }
  }

  const order = [...languages, ...LANGUAGES.filter((l) => !languages.includes(l))]
  const wanted = key(typed)
  const lower = wanted.toLowerCase()

  // Exact spelling first, then without regard to case ("nf3"), each in the languages' order.
  for (const sameCase of [true, false]) {
    for (const language of order) {
      const matches = uniqueMoves(
        legal.filter((m) => spellings(m, language).some((s) => (sameCase ? s === wanted : s.toLowerCase() === lower))),
      )
      if (matches.length === 1) return { ok: true, move: toTypedMove(matches[0]) }
      if (matches.length > 1) return { ok: false, reason: 'ambiguous' }
    }
  }

  for (const language of order) {
    if (uniqueMoves(legal.filter((m) => looseSpelling(m, language) === wanted)).length > 1) return { ok: false, reason: 'ambiguous' }
  }

  return { ok: false, reason: MOVE_SHAPED.test(wanted) ? 'illegal' : 'unknown' }
}

export type PieceName = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn'

export interface PieceGroup {
  piece: PieceName
  squares: string[]
}

export interface PositionText {
  toMove: 'white' | 'black'
  white: PieceGroup[]
  black: PieceGroup[]
}

const PIECE_ORDER: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p']
const PIECE_NAME: Record<PieceSymbol, PieceName> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

// The position as a list a screen reader can read ("Rei: g1; Torres: a1, f1"), side by side,
// as Lichess's blind mode reads the pieces of each side.
export function describePosition(fen: string): PositionText {
  const game = new Chess(fen)
  const squares: Record<'w' | 'b', Record<PieceSymbol, string[]>> = {
    w: { k: [], q: [], r: [], b: [], n: [], p: [] },
    b: { k: [], q: [], r: [], b: [], n: [], p: [] },
  }
  for (const row of game.board()) {
    for (const cell of row) if (cell) squares[cell.color][cell.type].push(cell.square)
  }
  const side = (color: 'w' | 'b'): PieceGroup[] =>
    PIECE_ORDER.filter((p) => squares[color][p].length > 0).map((p) => ({ piece: PIECE_NAME[p], squares: [...squares[color][p]].sort() }))
  return { toMove: game.turn() === 'w' ? 'white' : 'black', white: side('w'), black: side('b') }
}

// The piece a level-1 hint marks on the board, said in words for whoever cannot see the mark.
export function hintedPiece(fen: string, san: string): { piece: PieceName; square: string } | null {
  try {
    const move = new Chess(fen).move(san)
    return { piece: PIECE_NAME[move.piece], square: move.from }
  } catch {
    return null
  }
}

// The opponent's reply, to be said aloud when the coach's words do not name it (the reply has a
// comment of its own). Null while it is still "thinking", once the student has moved, or when the
// coach says something else ("Adversário jogou ...", a wrong move, a hint).
export function opponentMoveToAnnounce<M extends { isOpponentResponse: boolean }>(
  current: M | undefined,
  status: GameStatus,
  comment: CoachLine,
): M | null {
  if (!current?.isOpponentResponse || status === 'thinking') return null
  // Only the reply's own comment leaves it unnamed; a verdict or a hint said since is about
  // the student's move, and repeating the reply then would be noise.
  return comment.kind === 'text' ? current : null
}
