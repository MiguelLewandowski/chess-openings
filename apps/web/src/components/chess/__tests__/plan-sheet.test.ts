import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LessonNext } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/locales'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { BOT_LEVELS } from '@/lib/sparring-bot'
import { useGameStore } from '@/store/GameStore'
import { demoLine } from '../demo-line'
import LessonReader from '../LessonReader'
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
    // The words name the opponent, so the link has to ask for him: the page's usual one is Clara.
    expect(BOT_LEVELS.find((level) => level.name === 'Bento')?.key).toBe('l400')
    expect(html).toContain('level=l400')
    // The game keeps the next moves in sight.
    expect(html).toContain('plan=O-O%2CNf3')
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

  it('says what comes before the steps, in the three languages', () => {
    toTheEnd()
    expect(text(sheet())).toContain('Dá para tomar algo de graça? Tome. Ele tomou algo? Retome.')
    expect(text(sheet('en'))).toContain('Can you take something for free? Take it.')
    expect(text(sheet('es'))).toContain('Si no, sigue los pasos.')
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

describe('what to play when the idea of the line never comes', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    useGameStore.setState(initial, true)
  })
  const end = (san: string, missed: { move: number; played: string }[] = []) => {
    vi.stubGlobal('window', { localStorage: { getItem: () => null }, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
    const moves = LINE.map((move, i) => (i === LINE.length - 1 ? { ...move, san, isOpponentResponse: false } : move))
    useGameStore.setState({ step: 'recall', status: 'completed', todo: [], missed, attemptId: 'a', exerciseMoves: moves, completion: { quality: 5, xpEarned: 15, intervalDays: 1, nextReview: '2026-12-18T12:00:00.000Z', pawn: null }, completionStatus: 'saved' })
    const ideas = { idea: 'Olhe f7.', plan: 'Olhe f7.', otherwise: NEXT.otherwise, reasons: {} }
    return text(render(createElement(LessonReader, { place, nextLessonUrl: '/lessons/next', nextLabel: 'Próxima lição', reviewable: true, hasPawn: true, playHref: '/jogar', ideas })))
  }

  it('closes the lesson, after a mate too', () => {
    for (const san of ['O-O', 'Qxf7#']) expect(end(san)).toContain('Se o golpe não vier Se ...d6 vier antes, jogue c3.')
  })

  // The three together did not fit in the page: the title already says it is mate.
  it('gives the line of the mate to a move to train', () => {
    const clean = end('Qxf7#')
    const missed = end('Qxf7#', [{ move: 1, played: 'a3' }])
    expect(missed).toContain('Xeque-mate!')
    expect(missed).toContain('Treinar')
    expect(missed).toContain('Se o golpe não vier')
    expect(clean).toMatch(/Xeque-mate! (?!Se o golpe)/)
    expect(missed).toMatch(/Xeque-mate! Se o golpe/)
  })
})
