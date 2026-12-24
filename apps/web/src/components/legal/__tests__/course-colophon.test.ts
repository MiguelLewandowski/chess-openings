import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { CourseColophon } from '../CourseColophon'

const t = messagesFor('pt').legal

const render = (props: { byHouse: boolean; opening: boolean }) =>
  renderToStaticMarkup(createElement(CourseColophon, { course: 'Sistema Londres', t, ...props }))

describe('CourseColophon', () => {
  it('says how a house opening was written and where its numbers come from', () => {
    const html = render({ byHouse: true, opening: true })
    expect(html).toContain(t.course.written)
    expect(html).toContain(t.course.numbers)
  })

  it('leaves the numbers out of a book that quotes none', () => {
    expect(render({ byHouse: true, opening: false })).not.toContain(t.course.numbers)
  })

  it("does not speak for the author of someone else's course", () => {
    const html = render({ byHouse: false, opening: true })
    expect(html).not.toContain(t.course.written)
    expect(html).not.toContain(t.course.numbers)
  })

  it('always gives the way to report a mistake', () => {
    expect(render({ byHouse: false, opening: false })).toContain('mailto:')
  })
})
