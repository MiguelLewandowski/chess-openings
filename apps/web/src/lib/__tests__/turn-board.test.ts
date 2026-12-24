import { describe, expect, it } from 'vitest'
import type { Api } from 'chessground/api'
import { setBoard } from '../turn-board'

function board(orientation: 'white' | 'black') {
  const calls: string[] = []
  const state = { orientation } as Api['state']
  return {
    calls,
    api: {
      state,
      set: (config: { orientation?: 'white' | 'black' }) => {
        calls.push('set')
        if (config.orientation) state.orientation = config.orientation
      },
      redrawAll: () => calls.push('redrawAll'),
    } as unknown as Api,
  }
}

describe('setBoard', () => {
  it('draws the board again after turning it, so the circles land on the layer on screen', () => {
    const { api, calls } = board('white')
    setBoard(api, { orientation: 'black' })
    expect(calls).toEqual(['set', 'redrawAll'])
  })

  it('leaves a board that does not turn alone: a redraw would cut the piece that is sliding', () => {
    const { api, calls } = board('black')
    setBoard(api, { orientation: 'black' })
    setBoard(api, { fen: '8/8/8/8/8/8/8/8' })
    expect(calls).toEqual(['set', 'set'])
  })
})
