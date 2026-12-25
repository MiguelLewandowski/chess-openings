import { LOCALE_TAG, type Locale } from '@/i18n/locales'
import { format, plural } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { Chess, type Move, type Square } from 'chess.js'
import type { MoveChallenge, PositionStatus } from '@chess-openings/domain'
import { capturedPiece, shutSquares, shutters, wayOut, wrongReason, type ImpossibleReason, type PieceAt, type SquareReason, type VerdictReason, type WrongReason } from './challenge-proof'
import type { Drawing, Ink } from './board/drawing'
import type { PieceType } from './fen'

// How the screen says what challenge-proof found: a sentence that names no square, the one mark
// on the board that shows it, and the name of the square for who cannot see the mark.

type T = Messages['challenge']

export interface Told {
  said: string
  where?: string
  drawings: Drawing[]
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const pieceAt = (t: T, { piece, square }: PieceAt) => format(t.pieceAt, { piece: t.piece[piece], square })
const whereIs = (t: T, square: Square, by?: PieceAt) => [by && `${capital(pieceAt(t, by))}.`, format(t.where, { square })].filter(Boolean).join(' ')

// Whether another piece on the board has the same name and colour.
function hasTwin(fen: string, square: Square): boolean {
  const chess = new Chess(fen)
  const piece = chess.get(square)
  return piece !== undefined && chess.findPiece(piece).length > 1
}

// The piece that does it, going to the marked square. When another one looks the same, the mark is
// the arrow that comes from it, and the sentence says "a rook".
function doer(t: T, fen: string, by: PieceAt, at: Square, ink: Ink): Pick<Told, 'where' | 'drawings'> & { by: string } {
  const twin = hasTwin(fen, by.square)
  return {
    by: (twin ? t.onePiece : t.piece)[by.piece],
    where: whereIs(t, at, by),
    drawings: [twin ? { from: by.square, to: at, ink } : { from: at, ink }],
  }
}

// What is wrong with an answer. `fen` is the position the reason was read from.
export function tellWrong(t: T, fen: string, reason: WrongReason | VerdictReason): Told {
  switch (reason.kind) {
    case 'flees':
    case 'king-takes':
    case 'captured':
    case 'blocked':
      return tellWayOut(t, t.wrong, fen, reason, 'red')
    case 'loses':
      return {
        said: format(t.wrong.loses, { wins: t.onePiece[reason.wins], loses: t.piece[reason.loses] }),
        where: whereIs(t, reason.at, reason.by),
        drawings: [{ from: reason.by.square, to: reason.at, ink: 'red' }],
      }
    default:
      return { said: t.wrong[reason.kind], drawings: [] }
  }
}

// A challenge of the mixed series says only that it is the student's turn, in the language of the lesson.
const ASKS_NOTHING = /^(?:sua vez|your turn|(?:es )?tu turno|te toca)[.!]?$/i
const ABOUT_THE_REQUEST: readonly WrongReason['kind'][] = ['no-check', 'no-capture', 'king-stays', 'not-between', 'elsewhere']

// Why the move is not the answer. When the request said nothing, a reason that leans on it would
// give away what to look for, or send the student to read it again: say where to look instead.
export function tellWrongMove(t: T, { ask, rule }: Pick<MoveChallenge, 'ask' | 'rule'>, move: Move): Told {
  const reason = wrongReason(rule, move)
  if (ASKS_NOTHING.test(ask.trim()) && ABOUT_THE_REQUEST.includes(reason.kind)) return { said: t.wrong.yourTurn, drawings: [] }
  return tellWrong(t, move.after, reason)
}

function tellWayOut(t: T, says: T['wrong'] | T['right'], fen: string, reason: Extract<WrongReason, { kind: 'flees' | 'king-takes' | 'captured' | 'blocked' }>, ink: Ink): Told {
  if (reason.kind === 'flees') return { said: says.flees, where: whereIs(t, reason.to), drawings: [{ from: reason.to, ink }] }
  if (reason.kind === 'king-takes') {
    return { said: format(says['king-takes'], { piece: t.piece[reason.piece] }), where: whereIs(t, reason.at), drawings: [{ from: reason.at, ink }] }
  }
  const { by, ...shown } = doer(t, fen, reason.by, reason.at, ink)
  return { said: format(says[reason.kind], { by }), ...shown }
}

// Why the square that was chosen is not one of those asked for.
export function tellSquare(t: T, fen: string, square: Square, reason: SquareReason): Told {
  if (reason.kind === 'square-attacked') {
    const { by, ...shown } = doer(t, fen, reason.by, square, 'red')
    return { said: format(t.wrong['square-attacked'], { by }), ...shown }
  }
  const said = reason.kind === 'not-reached' ? capital(format(t.wrong['not-reached'], { by: t.piece[reason.by.piece] })) : t.wrong[reason.kind]
  return { said, where: whereIs(t, square), drawings: [{ from: square, ink: 'red' }] }
}

export function tellImpossible(t: T, reason: ImpossibleReason): Told {
  if (reason.kind === 'walks') return { said: t.impossible[reason.piece], drawings: [] }
  if (reason.kind === 'in-the-way') return { said: t.impossible['in-the-way'], where: whereIs(t, reason.at), drawings: [{ from: reason.at, ink: 'red' }] }
  return { said: t.impossible[reason.kind], drawings: [] }
}

export function sayRightMove(t: T, { rule }: Pick<MoveChallenge, 'rule'>, move: Move): string {
  if (rule === 'check') return t.right.check
  if (rule === 'capture' || rule === 'safe-capture') {
    const won = capturedPiece(move)
    return won ? format(t.right.won, { piece: t.onePiece[won] }) : t.right.other
  }
  return rule === 'flee' || rule === 'block' ? t.right[rule] : t.right.other
}

// What stands on the board, with its proof: who shuts each square, or the way out.
export function tellStatus(t: T, locale: Locale, status: PositionStatus, fen: string): Told {
  if (status === 'mate' || status === 'stalemate') {
    const shut = tellShut(t, locale, fen)
    return { ...shut, said: [t.right[status], shut.said].filter(Boolean).join(' ') }
  }
  const out = wayOut(fen)
  return out ? tellWayOut(t, t.right, fen, out, 'green') : { said: t.right.other, drawings: [] }
}

// Who shuts the squares around a king with nowhere to go. The board lights them, so the sentence
// only has to say which pieces they are.
export function tellShut(t: T, locale: Locale, fen: string): Told {
  const list = new Intl.ListFormat(LOCALE_TAG[locale], { type: 'conjunction' })
  const groups = shutters(shutSquares(fen))
  const own = groups.find(({ by }) => by === 'own')?.squares.length ?? 0
  const rivals = groups.flatMap(({ by }) => (by === 'own' ? [] : [by]))
  const lit = groups.reduce((sum, { by, squares }) => sum + (by === 'own' ? 0 : squares.length), 0)

  const kinds = new Map<PieceType, PieceAt[]>()
  for (const by of rivals) kinds.set(by.piece, [...(kinds.get(by.piece) ?? []), by])
  const names = [...kinds].map(([piece, same]) => (same.length > 1 ? t.pieces : hasTwin(fen, same[0].square) ? t.onePiece : t.piece)[piece])
  const said = [
    rivals.length > 0 && capital(plural(locale, rivals.length, t.shuts, { by: list.format(names), squares: plural(locale, lit, t.marked) })),
    own > 0 && (rivals.length > 0 ? plural(locale, own, t.ownPieces) : t.onlyOwnPieces),
  ]
  const where = groups.map(({ by, squares }) => {
    const named = list.format([...squares].sort())
    return by === 'own' ? format(t.ownPiecesAt, { squares: named }) : capital(format(t.shutsAt, { by: pieceAt(t, by), squares: named }))
  })
  return { said: said.filter(Boolean).join(' '), where: where.join(' '), drawings: [] }
}
