import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { OpeningSummary } from '@chess-openings/domain'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { LessonHero, type LessonHeroProps } from '../LessonHeroes'

const t = messagesFor('pt')

const course = (slug: string, name: string, extra: Partial<OpeningSummary> = {}) =>
  ({
    id: slug,
    slug,
    name,
    language: 'pt',
    isTutorial: false,
    lessons: [{ id: `${slug}-1`, order: 1 }],
    paths: [],
    ...extra,
  }) as unknown as OpeningSummary

// The Bishop's Opening holds the landing lesson's path (ENTRY_COURSE.pt) among its paths.
const BOOKS = [
  course('primeiros-passos', 'Primeiros passos', { isTutorial: true }),
  course('abertura-do-bispo', 'Abertura do Bispo', {
    paths: [{ slug: 'abertura-do-bispo-equilibrado', lessons: [] }],
  } as unknown as Partial<OpeningSummary>),
  course('caro-kann', 'Caro-Kann'),
  course('sistema-londres', 'Sistema Londres'),
  course('defesa-francesa', 'Defesa Francesa'),
]

const props = (variant: LessonHeroProps['variant']): LessonHeroProps => ({
  variant,
  home: t.home,
  locale: 'pt',
  books: BOOKS,
  covers: new Map(),
  firstLesson: '/lessons/bispo-1',
  firstSteps: '/lessons/passos-1',
})

const render = (variant: LessonHeroProps['variant']) =>
  renderToStaticMarkup(
    createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, createElement(LessonHero, props(variant))),
  )

const count = (html: string, needle: string) => html.split(needle).length - 1

describe('LessonHero', () => {
  it.each(['a', 'b', 'c'] as const)('variant %s opens on the real lesson, with one title and one main button', (variant) => {
    const html = render(variant)
    expect(html).toContain('id="hero-licao"')
    // The lesson's walnut frame and notebook page, as on the lesson page.
    expect(html).toContain('bg-(--board-frame)')
    expect(html).toContain('nb-plain')
    expect(count(html, '<h1')).toBe(1)
    expect(html).toContain(t.home.hero.play)
    expect(count(html, t.home.hero.open)).toBe(1)
    expect(html).toContain(t.home.hero.beginnerLink)
  })

  it('B puts the lesson inside the app, with the menu as an inert picture', () => {
    const html = render('b')
    expect(html).toContain(`aria-label="${t.home.heroLesson.window}"`)
    expect(html).toContain('wood-side')
    expect(html).toMatch(/<aside[^>]*inert/)
  })

  it('C sets a shelf of four books beside the lesson, the lesson\'s own book first and opening here', () => {
    const html = render('c')
    const shelf = html.slice(html.indexOf('hero-shelf-row'))
    expect(count(shelf, 'class="shelf-book"')).toBe(4)
    expect(shelf.indexOf('/openings/abertura-do-bispo')).toBeLessThan(shelf.indexOf('/openings/primeiros-passos'))
    expect(count(shelf, t.home.heroLesson.here)).toBe(1)
  })

  it('A and B leave the shelf for under the first screen', () => {
    expect(render('a')).not.toContain('hero-shelf-row')
    expect(render('b')).not.toContain('hero-shelf-row')
  })
})
