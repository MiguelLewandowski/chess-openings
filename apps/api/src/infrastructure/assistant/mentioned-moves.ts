import type { Move } from 'chess.js'
import { boardKey, foldText, moveLabel, sideToMove, type MentionedMove, type PositionQuestion } from '@chess-openings/domain'
import { legalMoves, passTurn, pieceOn } from './board'
import { QUESTION_WORDS, anyPiece, pieceNamed, type QuestionWords } from './words'

// Which move is the student talking about? "por que não tomar em c5?", "what if he plays e5?",
// "12.Cxe4", "bd3". Words are only a wish; the board decides.

const MAX_MOVES = 3

interface Wish {
  pieces?: string[]
  square?: string
  file?: string
  capture?: boolean
  castle?: 'short' | 'long'
  number?: number
  raw: string
}

// The same letter is a different piece in each language: R is rei or rook. The board decides.
const LETTERS: Record<string, string[]> = { K: ['k'], Q: ['q'], N: ['n'], B: ['b'], C: ['n'], D: ['q'], T: ['r'], R: ['r', 'k'], A: ['b'] }
const TYPED_MOVE = /(?<![A-Za-z\d])(?:(\d{1,3})\.(?:\.\.)?\s?)?([KQRBNDTCA])?([a-h])?[1-8]?(x)?([a-h][1-8])(?![A-Za-z\d])/g

export function wishesIn(question: string, words: QuestionWords): Wish[] {
  const wishes: Wish[] = []
  const add = (wish: Wish) => {
    const same = (other: Wish) => other.square === wish.square && other.capture === wish.capture && other.castle === wish.castle && String(other.pieces) === String(wish.pieces)
    if (!wishes.some(same)) wishes.push(wish)
  }
  // "bd3", "cf3": typed on a phone, without the capital letter. "bxc5" stays a pawn's capture.
  const text = question
    .normalize('NFC')
    .replace(/(?<![A-Za-z\d.])([nbrqkcdt])(x?[a-h][1-8])(?![A-Za-z\d])/g, (typed, letter: string, rest: string) => (/^[bcd]$/.test(letter) && rest.startsWith('x') ? typed : letter.toUpperCase() + rest))
  const plain = foldText(text)
  const piece = anyPiece(words.pieces)
  const taking = new RegExp(String.raw`\b(?:${words.take})(?:\s+(?!(?:${words.stop})\b)\w+){0,3}\s*$`)
  const pieceBefore = new RegExp(String.raw`\b(${piece})(?:\s+(?:${words.toward}))*\s*$`)
  const pieceAfter = new RegExp(String.raw`^\s*(?:${words.with})\s+(?:(?:${words.article})\s+)?(${piece})\b`)
  const letterOf = (name: string | undefined) => (name ? pieceNamed(words.pieces, name) : undefined)

  for (const match of text.matchAll(TYPED_MOVE)) {
    const [whole, number, letter, file, takes, square] = match
    const before = plain.slice(Math.max(0, match.index - 34), match.index)
    const after = plain.slice(match.index + whole.length, match.index + whole.length + 26)
    const base: Wish = { square, raw: whole.trim(), number: number ? Number(number) : undefined }
    if (letter) {
      add({ ...base, pieces: LETTERS[letter], file, capture: takes ? true : undefined })
      continue
    }
    if (file || takes) {
      add({ ...base, pieces: ['p'], file, capture: true })
      continue
    }
    const named = letterOf(pieceAfter.exec(after)?.[1] ?? pieceBefore.exec(before)?.[1])
    if (taking.test(before)) add({ ...base, capture: true, pieces: named ? [named] : undefined })
    else if (number || !words.aboutSquare.test(before) || (named && !words.standingOn.test(before))) add({ ...base, pieces: [named ?? 'p'] })
  }
  if (words.castleLong.test(plain)) add({ castle: 'long', raw: 'O-O-O' })
  else if (words.castle.test(plain)) add({ castle: 'short', raw: 'O-O' })
  if (wishes.length === 0) {
    const take = new RegExp(String.raw`\b(?:${words.take})\b(?:\s+(?:${words.with})\s+(?:(?:${words.article})\s+)?(${piece}))?`).exec(plain)
    const named = letterOf(take?.[1])
    if (take) add({ capture: true, pieces: named ? [named] : undefined, raw: take[0] })
  }
  return wishes
}

function fits(wish: Wish, move: Move): boolean {
  if (wish.castle) return move.san.replace(/[+#]/g, '') === (wish.castle === 'long' ? 'O-O-O' : 'O-O')
  return (
    (!wish.square || move.to === wish.square) &&
    (!wish.pieces || wish.pieces.includes(move.piece)) &&
    (!wish.capture || !!move.captured) &&
    (!wish.file || move.from.startsWith(wish.file))
  )
}

export function mentionedMoves({ question, game, student, language }: PositionQuestion): { moves: MentionedMove[]; illegal: string[] } {
  const words = QUESTION_WORDS[language]
  const { fens } = game
  const plain = foldText(question)
  const wishes = wishesIn(question, words)
  const moves: MentionedMove[] = []
  const illegal: string[] = []
  const current = fens[fens.length - 1]
  const previous = fens[fens.length - 2]
  const other = passTurn(current)

  const instead = insteadOfPlayed(wishes, fens, words.insteadOf.test(plain))
  if (instead) return { moves: instead, illegal }

  const push = (wish: Wish, fen: string, when: MentionedMove['when']): boolean => {
    const found = legalMoves(fen).filter((move) => fits(wish, move))
    for (const move of found.slice(0, wish.square || wish.castle ? 2 : 3)) {
      if (!moves.some((known) => known.san === move.san && known.fen === fen)) moves.push({ san: move.san, fen, label: moveLabel(fen, move.san), when })
    }
    return found.length > 0
  }
  const opponentsTurn = words.ifOpponent.test(plain)

  for (const wish of wishes) {
    if (wish.number !== undefined) {
      const at = fens.findIndex((fen) => Number(fen.split(' ')[5]) === wish.number && legalMoves(fen).some((move) => fits(wish, move)))
      if (at >= 0 && push(wish, fens[at], at === fens.length - 1 ? 'now' : 'before')) continue
    }
    // "What does he want with e5?": the move that has just landed there, not a capture on it.
    if (previous && wish.square && !wish.capture) {
      const played = legalMoves(previous).find((move) => fits(wish, move) && boardKey(move.after) === boardKey(current))
      if (played) {
        moves.push({ san: played.san, fen: previous, label: moveLabel(previous, played.san), when: 'before' })
        continue
      }
    }
    if (opponentsTurn && sideToMove(current) === student && other && push(wish, other, 'threat')) continue
    // Right after the student's own move, "why not Ne5?" is about that move, even when the other
    // side could play it now.
    if (words.whyNot.test(plain) && !opponentsTurn && previous && sideToMove(current) !== student && push(wish, previous, 'before')) continue
    if (push(wish, current, 'now')) continue
    // "b4 and then b5": the second belongs to the future, not to the game already played.
    if (words.andThen.test(plain) && moves.some((move) => move.when === 'now')) continue
    if (fens.slice(0, -1).reverse().some((fen) => push(wish, fen, 'before'))) continue
    if (other && push(wish, other, 'threat')) continue
    // A bare square that is no move at all is just a square, and a piece can be named where it stands.
    const piece = wish.pieces?.find((name) => name !== 'p')
    const standing = !!wish.square && !!piece && pieceOn(current, wish.square) === piece
    if (wish.castle || (wish.square && !standing && (piece || wish.raw !== wish.square))) illegal.push(wish.raw)
  }
  return { moves: moves.slice(0, MAX_MOVES), illegal }
}

// "g6 instead of e6", with e6 already played: g6 belongs to the same moment.
function insteadOfPlayed(wishes: Wish[], fens: string[], asked: boolean): MentionedMove[] | null {
  if (!asked || wishes.length !== 2) return null
  for (let i = fens.length - 2; i >= 0; i--) {
    const played = legalMoves(fens[i]).find((move) => fits(wishes[1], move) && boardKey(move.after) === boardKey(fens[i + 1]))
    if (!played) continue
    const wanted = legalMoves(fens[i]).find((move) => fits(wishes[0], move))
    return wanted ? [wanted, played].map((move) => ({ san: move.san, fen: fens[i], label: moveLabel(fens[i], move.san), when: 'before' as const })) : null
  }
  return null
}
