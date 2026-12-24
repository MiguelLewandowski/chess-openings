// Timing for the training session, in milliseconds. Single source of truth so
// the cadence isn't scattered across the store and components.
export const OPPONENT_THINK_MS = 300 // pause before the opponent's reply appears
// The same pause where the student plays along the arrow and the reply comes with nothing to read
// before it: slower, so the move that came is seen; the line's first move comes a little sooner.
export const SILENT_REPLY_MS = 900
export const FIRST_REPLY_MS = 700
// When the sentence about a move appears: after the piece has landed (it slides for 200), or almost
// at once when the student put it there.
export const LANDED_MS = 240
export const OWN_MOVE_LANDED_MS = 60
// Without a move for this long, the page says again whose turn it is.
export const IDLE_REMINDER_MS = 9000
export const AUTO_ADVANCE_MS = 600 // delay before auto-playing the next reply (blunder mode)
export const NEXT_PUZZLE_MS = 2000 // delay before moving to the next puzzle
