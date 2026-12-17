import { Chess } from 'chess.js'

// Which wooden sound a move makes. Pure, so every board (lessons, puzzles, /play, the quiz)
// picks the same one from the same move.

export type MoveSoundKind = 'move' | 'capture' | 'check' | 'castle' | 'promote'
export type SideColor = 'white' | 'black'

// The check wins over everything (the student must notice it), then the rarer events.
export function moveSoundKind(move: { san: string; flags?: string }): MoveSoundKind {
  const { san } = move
  const flags = move.flags ?? ''
  if (san.includes('+') || san.includes('#')) return 'check'
  if (flags.includes('p') || san.includes('=')) return 'promote'
  if (flags.includes('k') || flags.includes('q') || san.startsWith('O-O')) return 'castle'
  if (flags.includes('c') || flags.includes('e') || san.includes('x')) return 'capture'
  return 'move'
}

// Board placement and side to move: enough to tell two positions apart, without tripping on the
// en passant and move counters, which writers of FENs fill in differently.
function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 2).join(' ')
}

// The sound of going from one position to the next, when exactly one legal move leads there.
// Anything else (the first position, going back, a jump of several plies, a new exercise) is
// silent.
export function soundForPositionChange(prevFen: string | null, nextFen: string): { kind: MoveSoundKind; color: SideColor } | null {
  if (!prevFen || prevFen === nextFen) return null
  let game: Chess
  try {
    game = new Chess(prevFen)
  } catch {
    return null
  }
  const target = positionKey(nextFen)
  for (const move of game.moves({ verbose: true })) {
    if (positionKey(move.after) === target) {
      return { kind: moveSoundKind(move), color: move.color === 'w' ? 'white' : 'black' }
    }
  }
  return null
}

// A wooden piece never lands twice the same: a few percent of pitch and a little volume, so a
// long session does not hammer the same sample into the ear.
export function woodVariation(random: () => number = Math.random): { pitch: number; gain: number } {
  return { pitch: 0.96 + random() * 0.08, gain: 0.88 + random() * 0.12 }
}
