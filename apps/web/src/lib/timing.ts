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
// From memory: the reply takes a breath; the first one leaves time to read what the page asks.
export const RECALL_REPLY_MS = 420
export const RECALL_INTRO_MS = 1500
// A refused move stays on its square long enough to be seen; one that also works, to be read about.
export const REFUSED_MS = 440
export const ALSO_SERVES_MS = 1900
// How long a move that does not work stands before the other side answers it.
export const REFUTE_MS = 420
// Still on the same move for this long: the hint button offers itself.
export const WANT_HINT_MS = 20_000
// The pieces going back to where another reply begins: each move, and the longest it may take in all.
export const REWIND_MS = 160
export const REWIND_MAX_MS = 1200
// The last move lands before the page turns.
export const LINE_END_MS = 380
export const AUTO_ADVANCE_MS = 600 // delay before auto-playing the next reply (blunder mode)
export const NEXT_PUZZLE_MS = 2000 // delay before moving to the next puzzle
