import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Api } from 'chessground/api'
import { setBoard } from '../turn-board'

function board(orientation: 'white' | 'black') {
  const drawn: string[] = []
  const state = { orientation, drawable: { prevSvgHash: '' }, dom: { redrawNow: () => drawn.push(state.drawable.prevSvgHash) } }
  const api = {
    state,
    set: (config: { orientation?: 'white' | 'black' }) => {
      if (config.orientation) state.orientation = config.orientation
    },
  } as unknown as Api
  return { api, state, drawn }
}

describe('setBoard', () => {
  const frames: (() => void)[] = []
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run))
  afterEach(() => void frames.splice(0))

  it('draws the layer on screen from scratch after a turn, whatever an older redraw left marked as done', () => {
    const { api, state, drawn } = board('white')
    setBoard(api, { orientation: 'black' })
    // The redraw asked for before the turn paints the layer that left the page.
    state.drawable.prevSvgHash = ''
    frames.forEach((run) => run())
    expect(drawn).toEqual(['turned'])
  })

  it('leaves a board that does not turn alone', () => {
    const { api } = board('black')
    setBoard(api, { orientation: 'black' })
    setBoard(api, { fen: '8/8/8/8/8/8/8/8' })
    expect(frames).toEqual([])
  })
})
