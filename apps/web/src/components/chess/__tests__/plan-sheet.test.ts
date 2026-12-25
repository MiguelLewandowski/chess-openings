import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LessonNext } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/locales'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { useGameStore } from '@/store/GameStore'
import { demoLine } from '../demo-line'
import { PlanSheet } from '../PlanSheet'
import { PlayAlong } from '../PlayAlong'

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
const store = () => useGameStore.getState()
const place = { title: 'O gambito' }
const LINE = demoLine(messagesFor('pt').home.demo.comments)
const NEXT: LessonNext = {
  sentence: 'O centro abriu, e o rei preto ainda está no meio',
  steps: [
    { san: 'O-O', from: 'e1', to: 'g1', why: 'o rei sai do centro' },
    { san: 'Nf3', from: 'g1', to: 'f3', why: 'o cavalo entra no jogo' },
  ],
  reply: 'd6',
  otherwise: 'Se ...d6 vier antes, jogue c3.',
}

const render = (screen: ReactElement, locale: Locale = 'pt') => renderToStaticMarkup(createElement(I18nProvider, { locale, messages: messagesFor(locale) } as ComponentProps<typeof I18nProvider>, screen))
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const toTheEnd = () => {
  store().setupExercise(ChessWrapper.STARTING_FEN, LINE, { exerciseId: 'watch', step: 'play' })
  LINE.forEach(() => store().playNextMove())
}
const sheet = (locale?: Locale, next = NEXT) => render(createElement(PlanSheet, { place, next, onwardLabel: 'De memória', onBack: () => {}, onOnward: () => {} }), locale)

describe('what to play once the line is over', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('says what the student has and the next moves by name, with one green button and the game from here', () => {
    toTheEnd()
    const html = sheet()
    expect(text(html)).toContain('E agora?')
    expect(text(html)).toContain('O centro abriu, e o rei preto ainda está no meio.')
    expect(text(html)).toMatch(/1 Roque : o rei sai do centro\..*2 .*o cavalo entra no jogo\./)
    expect(html.split('data-go="true"').length - 1).toBe(1)
    expect(html).toContain('/play?fen=')
    expect(text(html)).toContain('Jogar daqui contra o Bento')
    expect(text(sheet('en'))).toContain('What now?')
    expect(text(sheet('en'))).toMatch(/1 Castle :/)
  })

  it('opens the game after the usual reply, on the turn of the student, or where the line ended', () => {
    toTheEnd()
    const from = (html: string) => new URLSearchParams(html.match(/fen=[^"&]+/)![0]).get('fen')!
    expect(store().fen.split(' ')[1]).toBe('b')
    expect(from(sheet()).split(' ')[1]).toBe('w')
    expect(from(sheet('pt', { ...NEXT, reply: null }))).toBe(store().fen)
  })

  it('has no moves nor game after a mate, but what to do when it never comes', () => {
    toTheEnd()
    const html = sheet('pt', { ...NEXT, steps: [], reply: null })
    expect(text(html)).toContain('Se o golpe não vier Se ...d6 vier antes, jogue c3.')
    expect(text(html)).toContain('De memória')
    expect(html).not.toContain('/play?fen=')
    expect(text(html)).not.toContain('siga os passos')
    expect(text(sheet())).toContain('Senão, siga os passos.')
    expect(text(sheet())).not.toContain('Se o golpe não vier')
  })

  it('is the way on from the end of the line, and only when the lesson has it', () => {
    toTheEnd()
    const along = (onPlan?: () => void) => text(render(createElement(PlayAlong, { place, onRecall: () => {}, onPlan })))
    const m = messagesFor('pt').play.along
    expect(along(() => {})).toContain(m.go)
    expect(along(() => {})).not.toContain(m.memory)
    expect(along()).toContain(m.memory)
  })
})
