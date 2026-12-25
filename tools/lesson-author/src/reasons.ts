import { Chess, type Move } from 'chess.js'
import { sanToPt, sideToMove } from './chess/notation'

// Why a move goes wrong, read off the board and said to the student in one Portuguese sentence.
// Only what the line shows: when it shows nothing plain, there is no sentence, and a person writes it.

const WORTH: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
export const worthOf = (piece: string | undefined): number => (piece ? WORTH[piece] : 0)

const NAMED: Record<string, string> = { p: 'o peão', n: 'o cavalo', b: 'o bispo', r: 'a torre', q: 'a dama', k: 'o rei' }
export const named = (piece: string): string => NAMED[piece]
const pronoun = (piece: string): string => NAMED[piece][0]

// Whether the capture (or promotion) stands: nobody takes back, or what was taken is worth more.
export function winsMaterial(move: Move): boolean {
  if (!move.captured && !move.promotion) return false
  const retaken = new Chess(move.after).moves({ verbose: true }).some((m) => m.to === move.to)
  return !retaken || worthOf(move.captured) > worthOf(move.piece)
}

// The most valuable thing the opponent takes for nothing after the move.
export function hanging(fen: string, san: string): Move | null {
  const chess = new Chess(fen)
  chess.move(san)
  const free = chess.moves({ verbose: true }).filter((reply) => reply.captured && winsMaterial(reply))
  return free.reduce<Move | null>((best, m) => (best && worthOf(best.captured) >= worthOf(m.captured) ? best : m), null)
}

// `line` starts with the opponent's reply.
export function damageOf(fen: string, san: string, line: readonly string[]): string | null {
  const student = sideToMove(fen)
  const chess = new Chess(fen)
  let previous = chess.move(san)
  if (chess.isStalemate()) return `Afoga o rei ${student === 'w' ? 'preto' : 'branco'}: ele não está em xeque e não tem lance. É empate.`
  const replies: Move[] = []
  // What the opponent really wins: taking back after an even trade is not winning anything.
  const spoils = new Set<Move>()
  for (const next of line) {
    const move = chess.move(next)
    if (move.color !== student) {
      replies.push(move)
      const givenFor = previous.to === move.to ? worthOf(previous.captured) : 0
      if (move.captured && worthOf(move.captured) > givenFor && winsMaterial(move)) spoils.add(move)
    }
    previous = move
  }
  const [first] = replies
  if (!first) return null
  if (first.captured && spoils.has(first)) return `Entrega ${named(first.captured)}: ${named(first.piece)} ${pronoun(first.captured)} toma em ${first.to}.`
  if (chess.isCheckmate() && chess.turn() === student) return replies.length === 1 ? `Leva mate: ${sanToPt(first.san)}.` : `Leva mate em ${replies.length} lances.`
  const queen = replies.find((m) => m.promotion && winsMaterial(m))
  if (queen) return `O peão adversário chega a ${queen.to} e vira dama.`
  // The race goes on past the line: every reply is the same pawn running home.
  const pawn = replies.at(-1)!
  if (replies.length >= 3 && replies.every((m) => m.piece === 'p' && m.from[0] === pawn.from[0])) {
    return `O rei não alcança mais o peão, que corre até ${pawn.to[0]}${pawn.color === 'w' ? 8 : 1} e vira dama.`
  }
  const loot = replies.find((m) => spoils.has(m))
  return loot ? `Perde ${named(loot.captured!)}: ${named(loot.piece)} ${pronoun(loot.captured!)} toma em ${loot.to}.` : null
}

// --- Which mistakes a person would play ------------------------------------------------------

// Without games to count, the moves that call for the hand: a stalemate that looks like a win, a
// promotion, a capture, a check, a pawn that runs, and then the piece the course moves, near its square.
export function temptation(fen: string, san: string, book: string): number {
  const move = new Chess(fen).move(san)
  const after = new Chess(move.after)
  if (after.isStalemate()) return 100
  const own = new Chess(fen).move(book)
  const promotion = move.promotion ? (move.promotion === 'q' ? 9 : -9) : 0
  const forcing = promotion + (move.captured ? 4 : 0) + (after.inCheck() ? 3 : 0) + (move.piece === 'p' ? 2 : 0)
  return forcing + (move.piece === own.piece ? 2 - distanceBetween(move.to, own.to) / 8 : 0)
}

const distanceBetween = (a: string, b: string): number => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a.charCodeAt(1) - b.charCodeAt(1)))

// --- What the exercise asks for --------------------------------------------------------------

// An instruction the course's move obeys. Another move that obeys it serves too, even a slower one;
// one that does not, however good, does not do what was asked.
export interface Ask {
  what: string
  obeys: (san: string) => boolean
  // "Qualquer casa da coluna": the exercise is about how the piece moves, so whatever obeys is right,
  // even a move that would be bad in a game.
  any: boolean
}

const ASKS: { text: RegExp; what: string; obeys: (san: string) => boolean }[] = [
  { text: /\b(re)?capture\b|\btome\b|\bpegue\b|\bcaptura\b(?=.*\?)/i, what: 'a captura', obeys: (san) => san.includes('x') },
  // One check, not "dê xeques de longe", which is a plan. \b does not know the letter ê.
  { text: /(?<!\p{L})(dê|encontre|procure)(?!\p{L})[^.!?]*\bxeque\b/iu, what: 'o xeque', obeys: (san) => /[+#]$/.test(san) },
  { text: /\bpromov/i, what: 'a promoção', obeys: (san) => san.includes('=Q') },
  { text: /\broque\b/i, what: 'o roque', obeys: (san) => san.startsWith('O-O') },
]

// "Mova o bispo", "leve a torre a qualquer casa da coluna": the exercise is about the piece.
const PIECE_ASKED = /\b(mova|salte|avance)\b|\bqualquer (casa|lance)\b/i
const ANY = /\bqualquer\b/i
const LETTERS: Record<string, string> = { N: 'n', B: 'b', R: 'r', Q: 'q', K: 'k', O: 'k' }
const pieceOf = (san: string): string => LETTERS[san[0]] ?? 'p'
const squareOf = (san: string): string => san.match(/[a-h][1-8]/g)?.at(-1) ?? san

// Only the instructions the course's own move carries out count: "tome a oposição" asks for no capture.
export function askOf(prompt: string, book: string): Ask | null {
  const any = ANY.test(prompt)
  const found = ASKS.filter(({ text, obeys }) => text.test(prompt) && obeys(book))
  if (found.length > 0) return { what: found.map((a) => a.what).join(' e '), obeys: (san) => found.every((a) => a.obeys(san)), any }
  if (!PIECE_ASKED.test(prompt)) return null
  const piece = pieceOf(book)
  const [file, rank] = squareOf(book)
  const sameFile = any && /\bcoluna\b/i.test(prompt)
  const sameRank = any && /\bfileira\b/i.test(prompt)
  const obeys = (san: string) => pieceOf(san) === piece && (!sameFile || squareOf(san)[0] === file) && (!sameRank || squareOf(san)[1] === rank)
  return { what: `um lance com ${named(piece)}${sameFile ? ` na coluna ${file}` : ''}${sameRank ? ` na fileira ${rank}` : ''}`, obeys, any }
}

export const disobeys = ({ what }: Ask): string => `É um bom lance, mas aqui o exercício pede ${what}.`
export const MATE_MISSED = 'Ainda ganha, mas havia mate agora.'
