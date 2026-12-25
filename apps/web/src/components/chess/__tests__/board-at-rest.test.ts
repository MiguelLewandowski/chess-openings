import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import Board from '../Board'

// A server render reads the store's initial state; this hook reads its current one.
vi.mock('@/store/GameStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/store/GameStore')>()
  type State = ReturnType<typeof real.useGameStore.getState>
  const hook = (selector?: (s: State) => unknown) => {
    const state = real.useGameStore.getState()
    return selector ? selector(state) : state
  }
  return { ...real, useGameStore: Object.assign(hook, real.useGameStore) }
})

const initial = useGameStore.getState()
const pieces = (props: ComponentProps<typeof Board> = {}) => {
  const shown = createElement(I18nProvider, { locale: 'pt', messages: messagesFor('pt') } as ComponentProps<typeof I18nProvider>, createElement(Board, props))
  return renderToStaticMarkup(shown).match(/class="board-piece"/g)?.length ?? 0
}

describe('the board before an exercise is open', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('shows the pieces waiting where the student is the one who starts, and nothing where a position is on its way', () => {
    expect(pieces({ atRest: true })).toBe(32)
    expect(pieces()).toBe(0)
  })

  it('gives its place to the exercise as soon as there is one', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
    const mate: ExerciseMove = { id: 'm0', parentId: null, san: 'Ra8#', fen: ChessWrapper.playMove(fen, 'Ra8#')!.newFen, isOpponentResponse: false, isMainLine: true }
    useGameStore.getState().setupExercise(fen, [mate], { exerciseId: 'x', playerColor: 'white' })
    expect(pieces({ atRest: true })).toBe(6)
  })
})
