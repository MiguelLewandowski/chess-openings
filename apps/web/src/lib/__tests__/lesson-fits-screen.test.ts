import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The owner's rule (17/12/2026, print of the lesson at 1812x862): the lesson fits on the screen
// without scrolling the page, with the actions always in view, on a computer and on a phone. The
// real measure is in the browser (scrollHeight equal to the window's height, the foot inside it);
// this locks the pieces of the layout that make it true, so undoing one fails here before it
// reaches a screen.

const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (path: string) => readFileSync(`${SRC}/${path}`, 'utf8')

interface LessonSources {
  css: string
  sheet: string
  shell: string
}

// Whether some rule of the selector has this declaration.
const declares = (css: string, selector: string, declaration: string) =>
  css.split(`\n${selector} {`).slice(1).some((rule) => rule.split('}')[0].includes(declaration))

function lessonFitsViolations({ css, sheet, shell }: LessonSources): string[] {
  const broken: string[] = []
  if (!declares(css, '.ls', '--tall: 100dvh') || !declares(css, '.ls', 'height: var(--tall)')) broken.push('the lesson is not one screen tall')
  if (!declares(css, '.ls-board', 'width: min(100cqw, 100cqh')) broken.push('the board is not sized by min(width, height left)')
  if (!['flex: 1', 'min-height: 0', 'overflow-y: auto'].every((d) => declares(css, '.ls-body', d))) broken.push('the page text does not scroll inside the sheet')
  if (!declares(css, '.ls-foot', 'flex: none')) broken.push('the actions can shrink out of view')
  const text = sheet.indexOf('data-lesson-text')
  if (text < 0 || sheet.indexOf('data-lesson-actions') < text) broken.push('the actions are not after the text, outside what scrolls')
  if (!/isGuest && !isLesson\(pathname\) && <GuestNotice/.test(shell)) broken.push('the guest notice takes a full row above the lesson')
  return broken
}

describe('the checker (golden case)', () => {
  it('flags the layout that made the lesson scroll', () => {
    const before: LessonSources = {
      css: '\n.ls { min-width: 0; }\n.ls-board { width: 100%; }\n.ls-body { padding: 6px; }\n.ls-foot { display: flex; }',
      sheet: '<div className="flex flex-col">{top}<Words /></div>',
      shell: '{user.isGuest && <GuestNotice />}',
    }
    expect(lessonFitsViolations(before)).toHaveLength(6)
  })
})

describe('the lesson fits the screen', () => {
  it('keeps every piece of the one-screen layout', () => {
    const sources: LessonSources = {
      css: read('components/chess/lesson.css').replaceAll('\r', ''),
      sheet: read('components/chess/LessonSheet.tsx'),
      shell: read('components/layout/AppShell.tsx'),
    }
    expect(lessonFitsViolations(sources)).toEqual([])
  })

  it('keeps the way on after the lesson in the foot, which never scrolls', () => {
    const end = read('components/chess/LessonEnd.tsx')
    const foot = end.indexOf('data-closing-actions')
    expect(foot).toBeGreaterThan(-1)
    expect(end.indexOf(': nextUrl}', foot)).toBeGreaterThan(foot)
    expect(end.indexOf('</LessonSheet>', foot)).toBeGreaterThan(end.indexOf(': nextUrl}', foot))
  })

  // Three steps of twelve words were cut under the green button: on a phone the board takes the
  // height the page leaves, never the other way round.
  it('gives the page on what to play next the height it needs', () => {
    const css = read('components/chess/lesson.css').replaceAll('\r', '')
    expect(css).toContain('.ls-book:has(.ls-plan:not([inert] *)) { grid-template-rows: minmax(0, 1fr) 5px auto; }')
    expect(css).toContain('.ls-book:has(.ls-plan:not([inert] *)) .ls-board { width: auto; height: min(100% - 12px, 100cqw)')
  })

  // On a phone the board was 290 of 390 px, with the text beside it always open (27/12/2026).
  it('gives the board the whole width of a phone, with the page as a drawer over it', () => {
    const css = read('components/chess/lesson.css').replaceAll('\r', '')
    const drawer = css.slice(css.indexOf('/* ── The drawer'), css.indexOf('@media (prefers-reduced-motion', css.indexOf('/* ── The drawer')))
    expect(drawer).toContain('--rest: calc(100cqh - 5px - min(100cqw, 100cqh - var(--page-room)))')
    expect(drawer).toContain('.ls-frame { padding: 0;')
    expect(drawer).toContain('.ls-pull { display: block;')
    expect(read('components/chess/LessonFrame.tsx')).toContain('data-drawer')
    expect(read('app/(app)/lessons/[lessonId]/loading.tsx')).toContain('data-drawer')
  })

  // The drawing is an <svg> as tall as its box, and its width comes from that height: in a box
  // without one the pawn's file was drawn zero pixels wide.
  it('gives the pawn at the end a height of its own', () => {
    const css = read('components/chess/lesson.css').replaceAll('\r', '')
    expect(declares(css, '.ls-file svg', 'height: calc(var(--sq)')).toBe(true)
    expect(declares(css, '.ls-stays', '--sq: 27px')).toBe(true)
    expect(read('components/chess/PawnWalk.tsx')).toContain('className="ls-file"')
  })
})
