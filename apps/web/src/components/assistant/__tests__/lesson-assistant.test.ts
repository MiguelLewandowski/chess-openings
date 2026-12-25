import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoLine } from '@/components/chess/demo-line'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { useGameStore } from '@/store/GameStore'
import { LessonAssistant } from '../LessonAssistant'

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

const t = messagesFor('pt')
const initial = useGameStore.getState()

const drawn = () => renderToStaticMarkup(createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, createElement(LessonAssistant)))

describe('the assistant at the foot of a lesson', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('waits for the exercise to open', () => {
    expect(drawn()).toBe('')
  })

  it('is one closed line along the arrow, away from memory and back at the end', () => {
    useGameStore.getState().setupExercise(ChessWrapper.STARTING_FEN, demoLine(t.home.demo.comments), { exerciseId: 'one', step: 'play' })
    expect(drawn()).toMatch(/^<button[^>]*aria-expanded="false"[^>]*>Pergunte ao assistente do curso<\/button>$/)
    useGameStore.setState({ step: 'recall', status: 'waiting' })
    expect(drawn()).toBe('')
    useGameStore.setState({ status: 'completed' })
    expect(drawn()).toContain('Pergunte ao assistente do curso')
  })
})
