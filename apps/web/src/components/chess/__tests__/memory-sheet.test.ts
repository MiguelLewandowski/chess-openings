import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { MemorySheet, MemoryStart } from '../MemorySheet'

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
const store = () => useGameStore.getState()

// 1.e4 e5 2.Nf3 Nc6 3.Bc4, where 2.Nc3 is as good as the book's move.
function line(): ExerciseMove[] {
  let fen = ChessWrapper.STARTING_FEN
  return ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'].map((san, index) => {
    fen = ChessWrapper.playMove(fen, san)!.newFen
    const alternatives = index === 2 ? { also: [{ san: 'Nc3', share: 0.2 }], miss: [], slip: [] } : null
    return { id: `m${index}`, parentId: index ? `m${index - 1}` : null, san, fen, isOpponentResponse: index % 2 === 1, isMainLine: true, coachInsights: { comment: 'Segredo do autor.' }, visualMarkers: null, alternatives } as unknown as ExerciseMove
  })
}
const reply = () => {
  store().playNextMove()
  store().commitOpponentMove()
}
const page = (review?: ComponentProps<typeof MemorySheet>['review'], instructed = false, applied = false) =>
  renderToStaticMarkup(createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, createElement(MemorySheet, { place: { title: 'Abertura' }, instructed, applied, review })))

describe('the page from memory', () => {
  beforeEach(() => store().setupExercise(ChessWrapper.STARTING_FEN, line(), { step: 'recall', coached: true }))
  afterEach(() => useGameStore.setState(initial, true))

  it('says once what to do, or how long it has been, and never what the author said', () => {
    expect(page()).toContain('Agora sem seta. O que você lembrar vira tinta.')
    const review = page({ daysAway: 6, paths: { seen: 1, total: 3 } })
    expect(review).toContain('Faz 6 dias. Jogue como você lembra.')
    expect(review).toContain('1 de 3 caminhos')
    store().handlePlayerMove('e2', 'e4')
    reply()
    expect(page()).not.toContain('Agora sem seta')
    expect(page()).not.toContain('Segredo')
  })

  it('says when the other side leaves the line, on a path already seen', () => {
    const [first, second, ...rest] = line()
    const other = { ...second, id: 'm9', san: 'c5', fen: ChessWrapper.playMove(first.fen, 'c5')!.newFen }
    const answer = { ...rest[0], id: 'n1', parentId: 'm9', fen: ChessWrapper.playMove(other.fen, 'Nf3')!.newFen }
    store().setupExercise(ChessWrapper.STARTING_FEN, [first, other, answer, second, ...rest], { step: 'recall', coached: true })
    expect(page()).not.toContain('mudaram')
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
    expect(page()).toContain('As pretas mudaram para 1...c5. Este caminho você já viu.')
    store().handlePlayerMove('g1', 'f3')
    expect(page()).not.toContain('mudaram')
  })

  // What the server sends must already be the page the script draws: anything else would jump.
  it('starts from the server as the very page the script then draws', () => {
    const body = (html: string) => html.match(/<div class="ls-memory">.*<div class="ls-answer">.*?<\/div>/)?.[0]
    const review = { daysAway: 6, paths: { seen: 1, total: 1 } }
    const practice = { id: 'p', initialFen: ChessWrapper.STARTING_FEN, moves: line(), intro: 'Avance o peão.' }
    const start = (instructed: boolean) =>
      renderToStaticMarkup(createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, createElement(MemoryStart, { place: { title: 'Abertura' }, watch: practice, practice, knownMoves: 2, instructed, review: instructed ? undefined : review })))
    store().setupExercise(practice.initialFen, practice.moves, { step: 'recall', coached: true, intro: practice.intro, knownMoves: 2 })
    expect(body(start(false))).toContain('Faz 6 dias')
    expect(body(start(false))).toBe(body(page(review)))
    expect(body(start(true))).toBe(body(page(undefined, true)))
  })

  it('keeps the instruction above the page in a lesson on the rules, and still hides what follows the move', () => {
    const [first, second, ...rest] = line()
    const moves = [{ ...first, coachInsights: { comment: 'Isso! Peão no centro.' } }, { ...second, coachInsights: { comment: 'Agora leve o cavalo para f3.' } }, ...rest] as ExerciseMove[]
    store().setupExercise(ChessWrapper.STARTING_FEN, moves, { step: 'recall', coached: true, intro: 'Avance o peão do rei duas casas.' })
    expect(page()).not.toContain('Avance o peão')
    expect(page(undefined, true)).toContain('Avance o peão do rei duas casas.')
    expect(page(undefined, true)).not.toContain('Agora sem seta')
    store().handlePlayerMove('e2', 'e4')
    expect(page(undefined, true)).not.toContain('Isso!')
    reply()
    expect(page(undefined, true)).toContain('Agora leve o cavalo para f3.')
    // A move that is not it is answered below, and the task stays.
    store().handlePlayerMove('b1', 'c3')
    store().handlePlayerMove('d2', 'd4')
    expect(page(undefined, true)).toContain('Agora leve o cavalo para f3.')
    expect(page(undefined, true)).toContain('não é o lance da lição')
    expect(page()).not.toContain('Agora leve o cavalo')
  })

  it('keeps the task of a new position above the page to the end, on its day too, and nothing that names the next move', () => {
    const [first, second, ...rest] = line()
    const moves = [first, { ...second, coachInsights: { comment: 'Agora leve o cavalo para f3.' } }, ...rest] as ExerciseMove[]
    const review = { daysAway: 6, paths: { seen: 1, total: 1 } }
    store().setupExercise(ChessWrapper.STARTING_FEN, moves, { step: 'recall', coached: true, intro: 'Você joga de brancas. Abra o centro.' })
    for (const html of [page(undefined, false, true), page(review, false, true)]) {
      expect(html).toContain('Você joga de brancas. Abra o centro.')
      expect(html).not.toContain('Agora sem seta')
      expect(html).not.toContain('como você lembra')
    }
    store().handlePlayerMove('e2', 'e4')
    reply()
    expect(page(undefined, false, true)).toContain('Você joga de brancas. Abra o centro.')
    expect(page(undefined, false, true)).not.toContain('Agora leve o cavalo')
  })

  it('writes in ink what was remembered and says it aloud', () => {
    store().handlePlayerMove('e2', 'e4')
    expect(page()).toMatch(/data-state="ink"[^>]*><b>e4<\/b><span class="sr-only">, sem ajuda/)
  })

  it('strikes the moves missed, and after the second gives the piece without charging for it', () => {
    store().handlePlayerMove('d2', 'd4')
    expect(page()).toContain('1.d4 não é o lance da lição. Tente outro ou peça uma pista.')
    store().handlePlayerMove('c2', 'c4')
    expect(page()).toContain('Mexa o peão de e2.')
    expect(page()).toMatch(/<s>d4<\/s><s>c4<\/s>/)
    expect(store()).toMatchObject({ hintLevel: 1, mistakes: 2, pieceHints: 0, helped: [] })
    // Asking for the move from there costs a shown move, and not a hint that was never asked for.
    store().requestHint()
    expect(page()).toContain('É 1.e4. Siga a seta.')
    expect(page()).toContain(t.play.along.forMe)
    expect(store()).toMatchObject({ pieceHints: 0, revealedMoves: 1, helped: [{ move: 1, help: 'answer' }] })
    store().playNextMove()
    expect(page()).toContain('data-state="failed"')
  })

  it('takes a move as good as the book’s for free, and shows the arrow on the second in a row', () => {
    store().handlePlayerMove('e2', 'e4')
    reply()
    store().handlePlayerMove('b1', 'c3')
    expect(page()).toContain('2.Cc3 também serve. O livro mexe o cavalo: ache.')
    store().handlePlayerMove('b1', 'c3')
    expect(page()).toContain('2.Cc3 também serve. O do livro é 2.Cf3: siga a seta.')
    store().playNextMove()
    expect(store()).toMatchObject({ mistakes: 0, pieceHints: 0, revealedMoves: 0, helped: [], currentNodeId: 'm2' })
  })
})
