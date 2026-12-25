import { LOCALE_TAG, type Locale } from '@/i18n/locales'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import type { MoveChallenge, PositionStatus } from '@chess-openings/domain'
import type { Move } from 'chess.js'
import { capturedPiece, shutSquares, shutters, wayOut, type ImpossibleReason, type PieceAt, type SquareReason, type VerdictReason, type WrongReason } from './challenge-proof'
import type { Drawing, Ink } from './board/drawing'

// How the screen says what challenge-proof found.

type T = Messages['challenge']

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const pieceAt = (t: T, { piece, square }: PieceAt) => format(t.pieceAt, { piece: t.piece[piece], square })

export function sayWrong(t: T, reason: WrongReason | VerdictReason | SquareReason): string {
  switch (reason.kind) {
    case 'flees':
      return format(t.wrong.flees, { at: reason.to })
    case 'king-takes':
      return format(t.wrong['king-takes'], { piece: t.piece[reason.piece], at: reason.at })
    case 'captured':
    case 'blocked':
    case 'square-attacked':
      return format(t.wrong[reason.kind], { by: pieceAt(t, reason.by), at: reason.at })
    case 'not-reached':
      return format(t.wrong['not-reached'], { by: t.piece[reason.by.piece], from: reason.by.square, at: reason.at })
    case 'loses':
      return format(t.wrong.loses, { wins: t.onePiece[reason.wins], loses: t.piece[reason.loses] })
    case 'not-free':
    case 'not-checker':
      return format(t.wrong[reason.kind], { at: reason.at })
    default:
      return t.wrong[reason.kind]
  }
}

export function sayImpossible(t: T, reason: ImpossibleReason): string {
  if (reason.kind === 'walks') return t.impossible[reason.piece]
  if (reason.kind === 'in-the-way') return format(t.impossible['in-the-way'], { at: reason.at })
  return t.impossible[reason.kind]
}

// The arrow of the reason: the way out, or who takes back.
export function drawReason(reason: WrongReason | VerdictReason | SquareReason, ink: Ink = 'red'): Drawing[] {
  switch (reason.kind) {
    case 'flees':
      return [{ from: reason.from, to: reason.to, ink }]
    case 'king-takes':
      return [{ from: reason.from, to: reason.at, ink }]
    case 'captured':
    case 'blocked':
    case 'loses':
    case 'square-attacked':
      return [{ from: reason.by.square, to: reason.at, ink }]
    default:
      return []
  }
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
export function sayStatus(t: T, locale: Locale, status: PositionStatus, fen: string): string {
  if (status === 'mate' || status === 'stalemate') return [t.right[status], sayShut(t, locale, fen)].filter(Boolean).join(' ')
  const out = wayOut(fen)
  if (!out) return t.right.other
  if (out.kind === 'flees') return format(t.right.flees, { at: out.to })
  if (out.kind === 'king-takes') return format(t.right['king-takes'], { piece: t.piece[out.piece], at: out.at })
  return format(t.right[out.kind], { by: pieceAt(t, out.by), at: out.at })
}

// Who shuts each square around a king with nowhere to go.
export function sayShut(t: T, locale: Locale, fen: string): string {
  const list = new Intl.ListFormat(LOCALE_TAG[locale], { type: 'conjunction' })
  return shutters(shutSquares(fen))
    .map(({ by, squares }) => {
      const names = list.format([...squares].sort())
      return by === 'own' ? format(t.ownPieces, { squares: names }) : capital(format(t.shuts, { by: pieceAt(t, by), squares: names }))
    })
    .join(' ')
}
