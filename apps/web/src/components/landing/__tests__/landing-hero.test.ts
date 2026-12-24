import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { loginPathFor } from '@/lib/safe-next-path'
import { LandingHero, landingClosing } from '../LandingHero'

const t = messagesFor('pt')

const render = ({ firstSteps }: { firstSteps: string | undefined } = { firstSteps: '/lessons/passos-1' }) =>
  renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>,
      createElement(LandingHero, { home: t.home, guest: t.common.guest, firstLesson: '/lessons/bispo-1', firstSteps, demoNext: '/lessons/bispo-2' }),
    ),
  )

const count = (html: string, needle: string) => html.split(needle).length - 1

describe('LandingHero', () => {
  it('opens on the real lesson: the walnut-framed board and the notebook page of the lesson screen', () => {
    const html = render()
    expect(html).toContain('id="hero-licao"')
    expect(html).toContain('bg-(--board-frame)')
    expect(html).toContain('data-lesson-sheet')
    expect(html).toContain('Comece por 1.e4. Siga a seta.')
  })

  it('has one title, says it is free, and leaves the green button to the lesson', () => {
    const html = render()
    expect(count(html, '<h1')).toBe(1)
    expect(html).toContain(`<em class="text-(--title-em)">${t.home.hero.play}</em>`)
    expect(html).toContain(t.home.hero.free)
    const [enter] = html.match(new RegExp(`<button[^>]*>${t.home.hero.enter}<`)) ?? []
    expect(enter).toBeDefined()
    expect(enter).not.toContain('bg-act')
  })

  // The line sits beside the title on a computer and under the lesson elsewhere: one of each.
  it('keeps the way in for someone who never played', () => {
    const html = render()
    expect(html).toMatch(new RegExp(`class="[^"]*hidden lg:flex"><span>${t.home.hero.beginner.replace('?', '\\?')}`))
    expect(html).toMatch(new RegExp(`class="[^"]*lg:hidden"><span>${t.home.hero.beginner.replace('?', '\\?')}`))
  })

  it('leaves the beginner\'s line out when there is no tutorial', () => {
    expect(render({ firstSteps: undefined })).not.toContain(t.home.hero.beginner)
  })
})

describe('landingClosing', () => {
  it('continues the landing lesson\'s own course where it exists (Portuguese)', () => {
    expect(landingClosing(t.home, '/lessons/bispo-2', '/lessons/bispo-1')).toEqual({
      url: loginPathFor('/lessons/bispo-2'),
      label: t.home.heroLesson.next,
      door: '/lessons/bispo-2',
    })
  })

  it.each(['en', 'es'] as const)('in %s, without that course, leads to the main button\'s lesson under its words', (locale) => {
    const home = messagesFor(locale).home
    expect(landingClosing(home, undefined, '/lessons/caro-1')).toEqual({
      url: loginPathFor('/lessons/caro-1'),
      label: home.hero.open,
      door: '/lessons/caro-1',
    })
  })

  it('falls back to signing up when there is no lesson at all', () => {
    expect(landingClosing(t.home, undefined, undefined)).toMatchObject({ url: '/register', door: null })
  })
})
