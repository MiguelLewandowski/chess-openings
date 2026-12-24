import type { SparringReward } from '@chess-openings/domain'
import { ChessWrapper } from './chess'
import { plyAfter, type Ply } from './sparring'

// The game against the bot, kept in the tab (sessionStorage) so a reload finds it where it was:
// one at a time, named by the address that opened it. The id goes along, so the same game sent
// again after a reload is still the same game for the API.

const STORAGE_KEY = 'chess-openings:sparring-game'

export interface SavedGame {
  gameId: string
  plies: Ply[]
  resigned: boolean
  help: { hints: number; undos: number; evalShown: boolean }
  // What the API answered when the game ended; null while it goes on (or was never answered).
  reward: SparringReward | null
}

interface TabStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export function saveGame(storage: TabStorage | null, address: string, game: SavedGame): void {
  const { plies, ...rest } = game
  // Only the moves: the positions come from playing them again, so an edited or cut value can
  // never put an impossible position on the board.
  const value = { address, startFen: plies[0].fen, lastMove: plies[0].lastMove, moves: plies.flatMap((p) => (p.uci ? [p.uci] : [])), ...rest }
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    // Storage blocked or full: the game goes on, only a reload would lose it.
  }
}

export function clearSavedGame(storage: TabStorage | null): void {
  try {
    storage?.removeItem(STORAGE_KEY)
  } catch {
    // Same as above.
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const count = (value: unknown): number => (typeof value === 'number' && value >= 0 ? value : 0)

export function readSavedGame(storage: TabStorage | null, address: string): SavedGame | null {
  let value: unknown
  try {
    value = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return null
  }
  if (!isRecord(value) || value.address !== address || typeof value.gameId !== 'string') return null
  if (typeof value.startFen !== 'string' || !ChessWrapper.isValidFen(value.startFen) || !Array.isArray(value.moves)) return null

  const from = value.lastMove
  const lastMove: Ply['lastMove'] = Array.isArray(from) && typeof from[0] === 'string' && typeof from[1] === 'string' ? [from[0], from[1]] : null
  const plies: Ply[] = [{ fen: value.startFen, san: null, uci: null, lastMove }]
  for (const move of value.moves) {
    const next = typeof move === 'string' ? plyAfter(plies[plies.length - 1].fen, move) : null
    if (!next) return null
    plies.push(next)
  }
  const help = isRecord(value.help) ? value.help : {}
  return {
    gameId: value.gameId,
    plies,
    resigned: value.resigned === true,
    help: { hints: count(help.hints), undos: count(help.undos), evalShown: help.evalShown === true },
    reward: isRecord(value.reward) ? (value.reward as unknown as SparringReward) : null,
  }
}
