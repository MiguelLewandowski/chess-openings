import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { CourseColophon } from '../CourseColophon'

const t = messagesFor('pt').legal

const render = (props: { author: string | null; draft?: boolean; opening: boolean }) =>
  renderToStaticMarkup(createElement(CourseColophon, { course: 'Sistema Londres', t, ...props }))

describe('CourseColophon', () => {
  it('says how a house opening was written and where its numbers come from', () => {
    const html = render({ author: null, opening: true })
    expect(html).toContain(t.course.written)
    expect(html).toContain(t.course.numbers)
  })

  it('leaves the numbers out of a book that quotes none', () => {
    expect(render({ author: null, opening: false })).not.toContain(t.course.numbers)
  })

  it("says that an author's course came from their classes and was approved by them", () => {
    const html = render({ author: 'Professor Exemplo', opening: true })
    expect(html).toContain('com ajuda de inteligência artificial, a partir das aulas de Professor Exemplo, que aprovou cada lição.')
    expect(html).not.toContain('Depois da sua aprovação')
    expect(html).not.toContain(t.course.numbers)
  })

  it('does not say a draft was approved: it shows its author the line to approve', () => {
    expect(render({ author: 'Professor Exemplo', draft: true, opening: true })).toContain('Depois da sua aprovação, o aluno lê aqui: “Texto escrito')
  })

  it('always gives the way to report a mistake', () => {
    expect(render({ author: 'Professor Exemplo', opening: false })).toContain('mailto:')
  })
})
