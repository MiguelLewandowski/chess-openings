import type { PieceCode } from './scene'
import type { Square } from './squares'

// Where each piece may go, as the screen says. The board plays nothing that is not here.
export type Moves = ReadonlyMap<Square, readonly Square[]>

// Whose pieces answer the hand: the side the moves belong to. A piece of that side with nowhere to
// go can still be picked up, so a blocked bishop does not feel like a dead board.
export function handOf(moves: Moves, position: ReadonlyMap<Square, PieceCode>): 'w' | 'b' | null {
  for (const from of moves.keys()) {
    const piece = position.get(from)
    if (piece) return piece[0] as 'w' | 'b'
  }
  return null
}

export type Touch = 'play' | 'pick' | 'none'

// What touching a square means, given the piece already picked.
export function touch(square: Square, picked: Square | null, moves: Moves, position: ReadonlyMap<Square, PieceCode>): Touch {
  if (picked && moves.get(picked)?.includes(square)) return 'play'
  const hand = handOf(moves, position)
  return hand !== null && position.get(square)?.[0] === hand ? 'pick' : 'none'
}

export interface Grip {
  from: Square
  // The piece was already picked when it was touched: a second tap lets it go.
  again: boolean
  // It has left its square with the pointer.
  carried: boolean
}

export type Outcome = { kind: 'play'; to: Square } | { kind: 'keep' } | { kind: 'drop' }

// What letting go means: `over` is the square under the pointer, null outside the board.
export function letGo(grip: Grip, over: Square | null, moves: Moves): Outcome {
  if (!grip.carried) return grip.again ? { kind: 'drop' } : { kind: 'keep' }
  if (over && moves.get(grip.from)?.includes(over)) return { kind: 'play', to: over }
  return { kind: over === grip.from ? 'keep' : 'drop' }
}
