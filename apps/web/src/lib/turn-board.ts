import type { Api } from 'chessground/api'
import type { Config } from 'chessground/config'

// Turning a chessground board rebuilds its layers. A redraw already asked for still paints on the
// old ones, off the page, and counts as done: the circles and arrows of the new position are lost.
// Drawing it all once more puts them on the board the student sees.
export function setBoard(board: Pick<Api, 'state' | 'set' | 'redrawAll'>, config: Config) {
  const turned = config.orientation !== undefined && config.orientation !== board.state.orientation
  board.set(config)
  if (turned) board.redrawAll()
}
