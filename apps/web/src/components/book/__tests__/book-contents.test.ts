import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { LessonPart, TrackBranch } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { courseIndex, teachesWholeOpening } from '@/lib/course-index'
import { BookContents } from '../BookContents'

let order = 0
const group = (part: LessonPart, branch: string | null, ...titles: string[]): TrackBranch => ({
  part,
  branch,
  lessons: titles.map((title) => ({ id: title, title, branch, order: ++order, state: 'OPEN' as const })),
})

const index = (branches: TrackBranch[], nextLessonId: string) => courseIndex({ branches, nextLessonId, paywalled: new Set(), openingName: 'Curso', tutorial: false, replies: {} })
const contents = (branches: TrackBranch[], nextLessonId: string) => {
  const groups = index(branches, nextLessonId)
  const t = messagesFor('en')
  const list = createElement(BookContents, { groups, language: 'en', locale: 'en', student: true, t })
  return renderToStaticMarkup(createElement(I18nProvider, { locale: 'en', messages: t } as ComponentProps<typeof I18nProvider>, list))
}
// The titles of the index, in order, with their level.
const headings = (html: string) => [...html.matchAll(/<h([2-4])[^>]*>(.*?)<\/h\1>/g)].map(([, level, body]) => `${level} ${body.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()}`)

const LINES = [group('LINES', '2...Cf6', 'One', 'Two'), group('LINES', '2...Bc5', 'Three')]
const WHOLE = [group('START', null, 'What an opening is'), ...LINES, group('MIDDLEGAME', null, 'Back rank'), group('ENDGAMES', null, 'Pawn up'), group('GAMES', null, 'A whole game')]

describe('the table of contents of a course in parts', () => {
  it('has a chapter for each part, with the replies inside the lines', () => {
    expect(headings(contents(WHOLE, 'Two'))).toEqual(['2 Contents', '3 Start here', '3 The lines', '4 Against 2...Nf6', '4 Against 2...Bc5', '3 Middlegame', '3 Endgames', '3 Model games'])
  })

  it('opens only the chapter the student is in', () => {
    const open = (html: string) => [...html.matchAll(/<details [^>]*open=""[^>]*>.*?<h[34][^>]*>(.*?)<\/h/g)].map(([, body]) => body.replace(/<[^>]+>/g, '').trim())
    expect(open(contents(WHOLE, 'Two'))).toEqual(['Against 2...Nf6'])
    expect(open(contents(WHOLE, 'A whole game'))).toEqual(['Model games'])
  })

  it('folds lines without branches under their own name', () => {
    const html = contents([group('START', null, 'What an opening is'), group('LINES', null, 'One')], 'One')
    expect(headings(html)).toEqual(['2 Contents', '3 Start here', '3 The lines'])
  })

  it('stays as it was for a course with only lines', () => {
    expect(headings(contents(LINES, 'One'))).toEqual(['2 Contents', '3 Against 2...Nf6', '3 Against 2...Bc5'])
    expect(headings(contents([group('LINES', null, 'One')], 'One'))).toEqual(['2 Contents'])
  })

  it('promises tactics, endgames and games only when the course has them all', () => {
    expect(teachesWholeOpening(index(WHOLE, 'One'))).toBe(true)
    expect(teachesWholeOpening(index(LINES, 'One'))).toBe(false)
    expect(teachesWholeOpening(index(WHOLE.slice(0, -1), 'One'))).toBe(false)
  })
})
