import type { Api } from 'chessground/api'
import type { Config } from 'chessground/config'

// Turning a chessground board rebuilds its layers. A redraw asked for just before still paints on the
// old ones, off the page, and counts as done: circles and arrows of the new position are lost, or the
// ones just taken away stay. Once that redraw has passed, the layer on screen is drawn from scratch.
export function setBoard(board: Pick<Api, 'state' | 'set'>, config: Config) {
  const { state } = board
  const turned = config.orientation !== undefined && config.orientation !== state.orientation
  board.set(config)
  if (!turned) return
  requestAnimationFrame(() => {
    state.drawable.prevSvgHash = 'turned'
    state.dom.redrawNow()
  })
}
