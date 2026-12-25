import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import type { ExerciseMove } from '@/store/GameStore'
import LessonSession from '../LessonSession'

const t = messagesFor('pt')
const move = { id: 'm1', parentId: null, san: 'e4', fen: ChessWrapper.playMove(ChessWrapper.STARTING_FEN, 'e4')!.newFen, isOpponentResponse: false, coachInsights: null, visualMarkers: null } as unknown as ExerciseMove
const line = (id: string) => ({ id, initialFen: ChessWrapper.STARTING_FEN, moves: [move] })
const review = { userId: 'u', exerciseId: 'practice', left: 2, daysAway: 9, paths: { seen: 1, total: 1 } }

const open = (changed: boolean) =>
  renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LessonSession, { place: { title: 'Dois' }, opening: { from: 'Curso', promise: null, again: !changed, changed }, watch: line('theory'), practice: line('practice'), nextUrl: '/painel', nextLabel: 'Fechar o dia', review }),
    ),
  )

describe('how a lesson the student has practised opens', () => {
  it('says that the line changed and only offers to see it', () => {
    const html = open(true)
    expect(html).toContain('Esta lição mudou. Veja a linha nova antes de jogar de memória.')
    expect(html).toContain(t.play.open.start)
    expect(html).not.toContain(t.play.open.known)
    expect(html).not.toContain(t.play.open.again)
  })

  it('offers memory first when the line is the one they know', () => {
    const html = open(false)
    expect(html).not.toContain('Esta lição mudou')
    expect(html).toContain(t.play.open.again)
  })
})
