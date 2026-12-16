import { Chess } from 'chess.js'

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
  target: 'lesson' | 'openings'
}

export function playBackLink(from: string | undefined): PlayBackLink {
  return from && /^\/lessons\/[\w-]+$/.test(from) ? { href: from, target: 'lesson' } : { href: '/openings', target: 'openings' }
}

// The address of a new game: from a position (the end of a lesson, or the start), with a side
// and an opponent; `lesson` is only the title shown above the board. `n` makes each request a
// new address, so "start the game" always starts a fresh one, even from the same position.
export function playHref({
  fen,
  color,
  level,
  lesson,
  nonce = Math.random().toString(36).slice(2, 10),
}: {
  fen?: string
  color: SparringColor
  level: string
  lesson?: string
  nonce?: string
}): string {
  const query = new URLSearchParams()
  if (fen) query.set('fen', fen)
  query.set('color', color)
  query.set('level', level)
  if (lesson) query.set('lesson', lesson)
  query.set('n', nonce)
  return `/play?${query.toString()}`
}
