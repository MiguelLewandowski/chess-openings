import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { useGameStore } from '@/store/GameStore'
import { demoLine } from '../demo-line'
import LessonSession from '../LessonSession'
import { OnceEnd } from '../OnceEnd'
import { PlayAlong } from '../PlayAlong'
import { PlayAlongMore } from '../PlayAlongMore'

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
vi.mock('@/app/actions/progress.actions', () => ({ completeExerciseAction: vi.fn() }))

const t = messagesFor('pt')
const initial = useGameStore.getState()
const store = () => useGameStore.getState()
const LINE = demoLine(t.home.demo.comments)
const place = { title: 'Uma partida inteira' }

const render = (screen: ReactElement) => renderToStaticMarkup(createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, screen))
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const greens = (html: string) => html.split('data-go="true"').length - 1

const setup = () => store().setupExercise(ChessWrapper.STARTING_FEN, LINE, { exerciseId: 'practice', step: 'play', once: true })
const toTheEnd = () => LINE.forEach(() => store().playNextMove())
const end = (props = {}) => render(createElement(OnceEnd, { place, takeaway: 'Peças prontas ganham.', nextUrl: '/lessons/l2', nextLabel: 'Próxima lição', trailStep: null, ...props }))

describe('a lesson that is played once', () => {
  afterEach(() => useGameStore.setState(initial, true))

  it('ends after the last move of the line, on its position, and takes no move there', () => {
    setup()
    toTheEnd()
    expect(store()).toMatchObject({ step: 'play', status: 'completed' })
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'close', status: 'completed', currentNodeId: LINE[LINE.length - 1].id })
    expect(store().handlePlayerMove('a2', 'a3')).toBe(false)
  })

  it('never offers the memory', () => {
    setup()
    const along = () => render(createElement(PlayAlong, { place, demo: false, onRecall: () => {} }))
    expect(render(createElement(PlayAlongMore, { played: LINE, branch: false, demo: false }))).not.toContain(t.play.open.known)
    toTheEnd()
    expect(text(along())).toContain(t.play.along.go)
    expect(text(along())).not.toContain(t.play.along.memory)
    expect(greens(along())).toBe(1)
  })

  it('is played again from the start, still once', () => {
    setup()
    toTheEnd()
    store().playNextMove()
    store().restartExercise()
    expect(store()).toMatchObject({ step: 'play', once: true, currentNodeId: null })
  })

  it('closes with the sentence that stays and one way on', () => {
    const html = end()
    expect(text(html)).toContain('Peças prontas ganham.')
    expect(html).toContain('href="/lessons/l2"')
    expect(greens(html)).toBe(1)
    expect(text(html)).not.toMatch(/volta (amanhã|em)/)
  })

  it('says when the result was not kept, and offers to try again', () => {
    useGameStore.setState({ completionStatus: 'failed' })
    expect(text(end())).toContain(t.play.close.offline)
    expect(end()).not.toContain('href="/lessons/l2"')
    expect(greens(end())).toBe(1)
  })

  it('opens on what to play, with the way past it for whoever knows', () => {
    const line = { id: 'practice', initialFen: ChessWrapper.STARTING_FEN, moves: LINE }
    const skip = { href: '/lessons/l2', label: t.play.open.skip }
    const open = (opening: object) =>
      render(createElement(LessonSession, { place, opening: { from: 'Curso', promise: null, again: true, once: true, ...opening }, once: { takeaway: null }, watch: line, practice: line, nextUrl: '/lessons/l2', nextLabel: 'Próxima lição' }))
    expect(open({ skip })).toContain('Já sei o que é uma abertura')
    for (const html of [open({ skip }), open({})]) {
      expect(html).toContain(t.play.open.start)
      expect(html).not.toContain(t.play.open.known)
      expect(html).not.toContain(t.play.open.again)
    }
  })
})
