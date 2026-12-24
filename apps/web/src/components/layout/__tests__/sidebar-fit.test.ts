import { createElement, type ComponentProps } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { describe, expect, it } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { SidebarContent, type ShellUser } from '../AppShell'

const t = messagesFor('pt')

const admin: ShellUser = { name: 'Admin Demo', email: 'admin@chess.dev', isAdmin: true, isGuest: false }

const CARDS_TODAY = 3

const ADMIN_HREFS = ['/admin/import', '/admin/cursos', '/admin/codigos', '/admin/vendas', '/admin/pedidos', '/admin/numeros']

// Waits for the cards (the count suspends on the promise) so the badge is in the markup.
async function render(props: Partial<ComponentProps<typeof SidebarContent>>): Promise<string> {
  const node = createElement(SidebarContent, {
    user: admin,
    pathname: '/painel',
    onNavigate: () => {},
    cards: Promise.resolve(CARDS_TODAY),
    ...props,
  })
  const { prelude } = await prerenderToNodeStream(
    createElement(I18nProvider, { locale: 'pt', messages: t } as ComponentProps<typeof I18nProvider>, node),
  )
  let html = ''
  for await (const chunk of prelude) html += String(chunk)
  return html
}

function firstClass(html: string): string {
  return /class="([^"]*)"/.exec(html)?.[1] ?? ''
}

// The element that opens with `marker` and everything up to the closing tag of the same name.
function elementWith(html: string, marker: string): string {
  const start = html.indexOf(marker)
  if (start < 0) return ''
  const open = html.lastIndexOf('<', start)
  const tag = /^<(\w+)/.exec(html.slice(open))?.[1] ?? 'div'
  let depth = 0
  const re = new RegExp(`<${tag}[\\s>]|</${tag}>`, 'g')
  re.lastIndex = open
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1
    if (depth === 0) return html.slice(open, m.index + m[0].length)
  }
  return html.slice(open)
}

// The owner's rule: the desktop sidebar never scrolls, in either width, from 600 px of height.
// The real measure is the Playwright check in docs/testes-e2e/2026-12-16-sidebar-sem-scroll;
// this locks the causes found: a scrolling container and the admin list stacked in the menu.
describe.each([
  ['expanded', false],
  ['collapsed', true],
])('desktop sidebar, %s', (_name, collapsed) => {
  it('does not scroll from 600 px of height', async () => {
    const html = await render({ collapsed, onToggle: () => {} })
    const root = firstClass(html)
    // The rail stays overflow-visible so its labels can spill to the right; the full menu clips.
    if (!collapsed) expect(root).toContain('overflow-hidden')
    expect(root).not.toMatch(/(^|\s)overflow-(x-|y-)?(auto|scroll)(\s|$)/)
  })

  it('keeps the admin links behind one control', async () => {
    const html = await render({ collapsed, onToggle: () => {} })
    expect(html.match(/popovertarget=/gi)).toHaveLength(1)
    const menu = elementWith(html, 'popover=')
    for (const href of ADMIN_HREFS) {
      expect(html.split(`href="${href}"`)).toHaveLength(2)
      expect(menu).toContain(`href="${href}"`)
    }
  })

  // The theme came after the rule: it shares the language's row (side by side) instead of
  // adding a row, and stays visible on short screens.
  it('puts the theme beside the language, in a row that was already there', async () => {
    const html = await render({ collapsed, onToggle: () => {} })
    const row = elementWith(html, `aria-label="${t.common.theme.group}"`)
    expect(row).toContain(`aria-label="${t.common.theme.label}"`)
    expect(row).toContain(`aria-label="${t.common.language.label}"`)
    expect(firstClass(row)).toMatch(/(^|\s)flex(\s|$)/)
    expect(firstClass(row)).not.toMatch(/flex-col|short:hidden/)
    expect(html.split(`aria-label="${t.common.theme.label}"`)).toHaveLength(2)
  })

  it('hides only the focus timer on a short screen', async () => {
    const html = await render({ collapsed, onToggle: () => {} })
    const shortHidden = [...html.matchAll(/<[^>]*class="[^"]*\bshort:hidden\b[^"]*"[^>]*>/g)].map((m) => m[0])
    expect(shortHidden.length).toBeGreaterThan(0)
    // Never the chapters, the profile or the way out.
    expect(elementWith(html, 'href="/profile"')).not.toContain('short:hidden')
    for (const tag of shortHidden) {
      expect(tag).not.toContain('toc-link')
      expect(tag).not.toContain('href="/profile"')
      expect(tag).not.toContain('type="submit"')
    }
  })
})

// The beginner trail is always a click away, whatever the student did or answered on the dashboard.
describe('trail entry', () => {
  it.each([
    ['expanded', { collapsed: false, onToggle: () => {} }],
    ['collapsed', { collapsed: true, onToggle: () => {} }],
    ['phone drawer', {}],
  ])('is in the %s menu, outside the admin popover', async (_name, props) => {
    const html = await render({ ...props, user: { ...admin, isAdmin: false } })
    expect(html.split('href="/trilha"')).toHaveLength(2)
    const adminHtml = await render(props)
    expect(elementWith(adminHtml, 'popover=')).not.toContain('href="/trilha"')
  })
})

describe('phone drawer', () => {
  it('never scrolls sideways', async () => {
    const html = await render({})
    const root = firstClass(html)
    expect(root).toContain('overflow-x-hidden')
    expect(root).not.toMatch(/(^|\s)overflow-(x-)?(auto|scroll)(\s|$)/)
  })

  it('lets the phone switch between light and dark too', async () => {
    const html = await render({})
    expect(html).toContain(`aria-label="${t.common.theme.label}"`)
    for (const option of ['system', 'light', 'dark']) expect(html).toContain(`value="${option}"`)
  })
})

// The owner: "the student does not even see that the cards exist". They get a chapter of their
// own, with the day's count beside the word that says what it counts, without a new line.
describe('cards chapter', () => {
  it.each([
    ['expanded', { collapsed: false, onToggle: () => {} }],
    ['collapsed', { collapsed: true, onToggle: () => {} }],
    ['phone drawer', {}],
  ])('is in the %s menu with the cards due today, and the menu keeps five chapters', async (_name, props) => {
    const html = await render(props)
    const chapters = [...html.matchAll(/<a[^>]*\btoc-link\b[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0])
    const chapter = (href: string) => chapters.find((a) => a.includes(`href="${href}"`)) ?? ''
    expect(chapters).toHaveLength(5)
    const link = chapter('/cartoes')
    expect(link).toContain(t.common.nav.cards)
    expect(link).toContain(`>${CARDS_TODAY}<`)
    expect(link).toContain(`${CARDS_TODAY} cartões para hoje`)
    // Only one badge: "Hoje" no longer carries the count.
    expect(chapter('/painel')).not.toBe('')
    expect(chapter('/painel')).not.toContain('bg-ribbon')
  })

  it('shows no badge when nothing is due', async () => {
    const html = await render({ collapsed: false, onToggle: () => {}, cards: Promise.resolve(0) })
    expect(elementWith(html, 'href="/cartoes"')).not.toContain('bg-ribbon')
  })

  it('keeps the profile one click away, from the name card or the avatar', async () => {
    for (const props of [{ collapsed: false, onToggle: () => {} }, { collapsed: true, onToggle: () => {} }, {}]) {
      const html = await render(props)
      expect(html).toContain('href="/profile"')
    }
  })
})

describe('the name card', () => {
  it.each([
    ['expanded', { collapsed: false, onToggle: () => {} }],
    ['phone drawer', {}],
  ])('says where it leads in the %s menu', async (_name, props) => {
    const html = await render(props)
    expect(html).toContain(`aria-label="${t.common.nav.viewProfile}: Admin Demo"`)
  })
})

// The menu has one number, the cards: goal, experience, level and streak are not kept there.
describe('one number', () => {
  it.each([
    ['expanded', { collapsed: false, onToggle: () => {} }],
    ['collapsed', { collapsed: true, onToggle: () => {} }],
    ['phone drawer', {}],
  ])('is all the %s menu counts', async (_name, props) => {
    const html = await render(props)
    expect(html.match(/bg-ribbon/g)).toHaveLength(1)
    expect(html).not.toContain('progressbar')
    expect(html).not.toMatch(/\bXP\b|Nível|Meta|Sequência/)
  })
})
