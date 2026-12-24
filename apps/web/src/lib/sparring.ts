import { Chess } from 'chess.js'
import { hasOpeningStart } from '@chess-openings/domain'
import { ChessWrapper } from './chess'

export type SparringColor = 'white' | 'black'

export interface UciMove {
  from: string
  to: string
  promotion?: string
}

// "bestmove e7e8q ponder d2d4" → { from: 'e7', to: 'e8', promotion: 'q' }. Null for anything
// else, including "bestmove (none)" when the side to move has no legal move.
export function parseBestMove(line: string): UciMove | null {
  const match = /^bestmove ([a-h][1-8])([a-h][1-8])([qrbn])?/.exec(line.trim())
  if (!match) return null
  return match[3] ? { from: match[1], to: match[2], promotion: match[3] } : { from: match[1], to: match[2] }
}

export function sideToMove(fen: string): SparringColor {
  return fen.split(' ')[1] === 'b' ? 'black' : 'white'
}

export interface MoveRow {
  number: number
  white: string | null
  black: string | null
}

// The game's moves paired by move number, counting from the starting position's own counter, so
// a game started at move 7 begins at 7 (with an empty white slot if Black moves first).
export function moveRows(moves: string[], startFen: string): MoveRow[] {
  const firstMoveNumber = Number(startFen.split(' ')[5]) || 1
  const offset = sideToMove(startFen) === 'black' ? 1 : 0
  const rows: MoveRow[] = []
  moves.forEach((move, i) => {
    const ply = i + offset
    if (ply % 2 === 0) rows.push({ number: firstMoveNumber + ply / 2, white: move, black: null })
    else if (rows.length === 0) rows.push({ number: firstMoveNumber, white: null, black: move })
    else rows[rows.length - 1].black = move
  })
  return rows
}

export type SparringOutcome =
  | { result: 'win' | 'loss'; reason: 'checkmate' }
  | { result: 'draw'; reason: 'stalemate' | 'repetition' | 'insufficient' | 'fifty-moves' }
  // Only the student resigns; the board never says so (see SparringBoard).
  | { result: 'loss'; reason: 'resigned' }

// How the game ended, from the student's point of view; null while it goes on. `history` is
// the list of positions played, needed to spot a threefold repetition.
export function sparringOutcome(history: string[], player: SparringColor): SparringOutcome | null {
  const fen = history[history.length - 1]
  const game = new Chess(fen)
  if (game.isCheckmate()) return { result: sideToMove(fen) === player ? 'loss' : 'win', reason: 'checkmate' }
  if (game.isStalemate()) return { result: 'draw', reason: 'stalemate' }
  if (game.isInsufficientMaterial()) return { result: 'draw', reason: 'insufficient' }
  if (game.isDrawByFiftyMoves()) return { result: 'draw', reason: 'fifty-moves' }
  if (isThreefold(history)) return { result: 'draw', reason: 'repetition' }
  return null
}

// Same placement, side to move, castling and en passant: the move counters are left out.
const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

function isThreefold(history: string[]): boolean {
  const last = positionKey(history[history.length - 1])
  return history.filter((fen) => positionKey(fen) === last).length >= 3
}

// Where the "back" link of the free game goes: the lesson that opened it (`from`), or the
// openings when the page was opened on its own. Only a lesson path: `from` ends up in a link,
// and an arbitrary URL would make the page an open redirect.
export interface PlayBackLink {
  href: string
  // Which words the link shows; the page writes them in the interface language.
  target: 'lesson' | 'course' | 'trail' | 'openings'
}

export function lessonOfPath(path: string | undefined): string | null {
  return /^\/lessons\/([\w-]+)$/.exec(path ?? '')?.[1] ?? null
}

export function playBackLink(from: string | undefined): PlayBackLink {
  if (from === '/trilha') return { href: from, target: 'trail' }
  if (from && /^\/openings\/[\w-]+$/.test(from)) return { href: from, target: 'course' }
  return from && lessonOfPath(from) ? { href: from, target: 'lesson' } : { href: '/openings', target: 'openings' }
}

// The position a line of moves leads to; null when one of them cannot be played.
export function fenAfter(line: readonly string[]): string | null {
  const chess = new Chess()
  try {
    for (const san of line) chess.move(san)
  } catch {
    return null
  }
  return chess.fen()
}

// The link that starts a game of the course's opening in one click: the server picks the position,
// the side and the opponent, and leads to the game's own address. Null for a course that has none.
export function openingGameHref(slug: string, lessonId?: string): string | null {
  if (!hasOpeningStart(slug)) return null
  return `/play/abertura/${slug}${lessonId ? `?licao=${encodeURIComponent(lessonId)}` : ''}`
}

// The address of a new game: from a position (the end of a lesson, or the start), with a side
// and an opponent; `lesson` is only the title shown above the board. `n` makes each request a
// new address, so "start the game" always starts a fresh one, even from the same position.
export function playHref({
  fen,
  color,
  level,
  lesson,
  lessonId,
  from,
  nonce = Math.random().toString(36).slice(2, 10),
}: {
  fen?: string
  color: SparringColor
  level: string
  lesson?: string
  // The lesson whose position the game starts from.
  lessonId?: string
  // Where "back" leads (see playBackLink), kept from the picker into the game.
  from?: string
  nonce?: string
}): string {
  const query = new URLSearchParams()
  if (fen) query.set('fen', fen)
  query.set('color', color)
  query.set('level', level)
  if (lesson) query.set('lesson', lesson)
  if (lessonId) query.set('licao', lessonId)
  if (from) query.set('from', from)
  query.set('n', nonce)
  return `/play?${query.toString()}`
}

// One position of the free game and the move that led to it (null for the first).
export interface Ply {
  fen: string
  san: string | null
  uci: string | null
  lastMove: [string, string] | null
}

// The position after a move (UCI) from `fen`, as the game keeps it; null when it is not legal.
export function plyAfter(fen: string, uci: string): Ply | null {
  const result = ChessWrapper.playMove(fen, { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
  if (!result) return null
  const move = result.moveDetails
  return { fen: result.newFen, san: move.san, uci: move.from + move.to + (move.promotion ?? ''), lastMove: [move.from, move.to] }
}

// The help taken during the game: the trail only counts a win without it (see isUnaidedGame).
export interface GameHelpCount {
  hints: number
  undos: number
  evalShown: boolean
}

export const NO_HELP: GameHelpCount = { hints: 0, undos: 0, evalShown: false }

export interface SparringReport extends GameHelpCount {
  gameId: string
  startFen: string
  moves: string[]
  player: SparringColor
  resigned: boolean
  level: string
  // The lesson the game was opened from, when there was one.
  lessonId?: string
}

// What goes to the API: the game's own first position and its moves (UCI), so a game that
// started from a redo is reported from that position, with only the moves played since.
export function gameReport({
  gameId,
  plies,
  player,
  resigned,
  level,
  help,
  lessonId,
}: {
  gameId: string
  plies: Ply[]
  player: SparringColor
  resigned: boolean
  level: string
  help: GameHelpCount
  lessonId: string | null
}): SparringReport {
  return { gameId, startFen: plies[0].fen, moves: plies.flatMap((p) => (p.uci ? [p.uci] : [])), player, resigned, level, ...help, ...(lessonId ? { lessonId } : {}) }
}

// "Redo from this move": a new game whose first position is the one before the mistake. The last
// move stays highlighted, so the student sees what was just played there.
export function redoFrom(plies: Ply[], index: number): Ply[] {
  const at = plies[index]
  return [{ fen: at.fen, san: null, uci: null, lastMove: at.lastMove }]
}

// The HTTP status in an error of the API client ("API error 404: …"); null for anything else
// (no answer at all, a timeout), which is a network failure, not a refusal.
export function apiErrorStatus(error: unknown): number | null {
  if (!(error instanceof Error)) return null
  const match = /^API error (\d{3})\b/.exec(error.message)
  return match ? Number(match[1]) : null
}
