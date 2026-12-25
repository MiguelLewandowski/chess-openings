import type { DiskCache } from './cache'
import { fetchWithBackoff, sleep } from './engine'

// Syzygy endgame tablebases (up to 7 pieces) through the public Lichess API. Unlike an engine,
// the answer is the truth: every position is solved, so a lesson checked against it cannot
// teach a move that throws the result away.

// The result for the side to move. Positions won or lost only past the 50-move rule ("cursed
// win", "blessed loss") are draws in a real game, so they count as draws here.
export type Outcome = 'win' | 'draw' | 'loss'

export const MAX_TABLEBASE_PIECES = 7

export interface TablebaseMove {
  san: string
  uci: string
  // For the side that played the move.
  outcome: Outcome | null
  // Plies to mate (when known) or to the next capture or pawn move, without sign.
  distance: number | null
  // Plies to mate, when known (up to 5 pieces). Unlike `distance`, two of them always compare.
  mate: number | null
}

export interface TablebaseResult {
  // For the side to move; null when the API does not know (more than 7 pieces, say).
  outcome: Outcome | null
  distance: number | null
  moves: TablebaseMove[]
}

export interface Tablebase {
  readonly name: string
  probe(fen: string): Promise<TablebaseResult | null>
}

// The raw answer of tablebase.lichess.ovh/standard. Each move's category is for the side to
// move after it (the opponent).
export interface LichessTablebaseAnswer {
  category: string
  dtz: number | null
  dtm: number | null
  moves: { uci: string; san: string; category: string; dtz: number | null; dtm: number | null }[]
}

export function outcomeOf(category: string): Outcome | null {
  switch (category) {
    case 'win':
      return 'win'
    case 'loss':
      return 'loss'
    case 'draw':
    case 'cursed-win':
    case 'blessed-loss':
      return 'draw'
    default:
      // "unknown", "maybe-win", "maybe-loss", "syzygy-win"...: no proof, no truth.
      return null
  }
}

const FLIP: Record<Outcome, Outcome> = { win: 'loss', draw: 'draw', loss: 'win' }

function distanceOf(dtm: number | null, dtz: number | null): number | null {
  const value = dtm ?? dtz
  return value === null || value === undefined ? null : Math.abs(value)
}

export function fromLichessAnswer(answer: LichessTablebaseAnswer): TablebaseResult {
  return {
    outcome: outcomeOf(answer.category),
    distance: distanceOf(answer.dtm, answer.dtz),
    moves: answer.moves.map((move) => {
      const opponent = outcomeOf(move.category)
      return { san: move.san, uci: move.uci, outcome: opponent ? FLIP[opponent] : null, distance: distanceOf(move.dtm, move.dtz), mate: distanceOf(move.dtm, null) }
    }),
  }
}

export function pieceCount(fen: string): number {
  return (fen.split(' ')[0].match(/[a-z]/gi) ?? []).length
}

// The public server asks for gentle use; the disk cache makes re-runs free.
const REQUEST_GAP_MS = 1000

export class LichessTablebase implements Tablebase {
  readonly name = 'syzygy (tablebase.lichess.ovh)'

  private lastRequest = 0

  constructor(private readonly cache?: DiskCache) {}

  async probe(fen: string): Promise<TablebaseResult | null> {
    if (pieceCount(fen) > MAX_TABLEBASE_PIECES) return null
    // A failed request is not cached: it would read as "no truth" on every later run.
    let answer = await this.cache?.get<LichessTablebaseAnswer>('tablebase', fen)
    if (!answer) {
      answer = (await this.fetch(fen)) ?? undefined
      if (answer) await this.cache?.set('tablebase', fen, answer)
    }
    return answer ? fromLichessAnswer(answer) : null
  }

  private async fetch(fen: string): Promise<LichessTablebaseAnswer | null> {
    await sleep(Math.max(0, this.lastRequest + REQUEST_GAP_MS - Date.now()))
    this.lastRequest = Date.now()
    const response = await fetchWithBackoff(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`)
    if (!response || !response.ok) return null
    return (await response.json()) as LichessTablebaseAnswer
  }
}
