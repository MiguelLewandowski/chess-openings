import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The owner's rule (17/12/2026, print of the lesson at 1812x862): on a computer the lesson fits on
// the screen without scrolling the page, with the actions always in view. The real measure is the
// browser check in docs/testes-e2e/2026-12-17-licao-cabe-na-tela/medir-licao.cjs (scrollHeight
// equal to the window's height at 1280x720, 1366x768, 1440x900 and 1920x1080); this locks the
// pieces of the layout that make it true, so undoing one fails here before it reaches a screen.

const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (path: string) => readFileSync(`${SRC}/${path}`, 'utf8')

interface LessonSources {
  page: string
  reader: string
  shell: string
}

// The opening tag of the first element carrying `attribute`, with its classes.
function tagWith(source: string, attribute: string): string | null {
  const at = source.indexOf(attribute)
  if (at < 0) return null
  const start = source.lastIndexOf('<', at)
  const end = source.indexOf('>', at)
  return source.slice(start, end + 1)
}

function lessonFitsViolations({ page, reader, shell }: LessonSources): string[] {
  const broken: string[] = []
  const sheet = tagWith(page, 'data-lesson-sheet') ?? ''
  if (!/@4xl:h-\[calc\(100dvh/.test(sheet)) broken.push('the sheet beside the board is not one screen tall')
  if (!/--lesson-board:min\([^\]]*100dvh[^\]]*100cqw/.test(sheet)) broken.push('the board is not sized by min(height, width left)')
  const text = tagWith(reader, 'data-lesson-text') ?? ''
  if (!['@4xl:flex-1', '@4xl:min-h-0', '@4xl:overflow-y-auto'].every((c) => text.includes(c))) {
    broken.push('the page text does not scroll inside the sheet')
  }
  if (!/data-lesson-actions/.test(reader)) broken.push('the actions are not marked for the browser check')
  if (!/isGuest && !isLesson\(pathname\) && <GuestNotice/.test(shell)) broken.push('the guest notice takes a full row above the lesson')
  return broken
}

describe('the checker (golden case)', () => {
  it('flags the layout that made the lesson scroll', () => {
    const before: LessonSources = {
      page: '<div data-lesson-sheet className="grid @4xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] @4xl:items-start">',
      reader: '<div className="flex flex-col">{top}<Words /></div>',
      shell: '{user.isGuest && <GuestNotice />}',
    }
    expect(lessonFitsViolations(before)).toHaveLength(5)
  })
})

// The end card (17/12/2026): the practice's closing words come open there, and the longest real
// one (the "Armadilha: 6..." card of the London System, ~242 characters) with a badge earned
// pushed "Próxima lição" out of a 1280x720 screen. The words are clamped to four lines with a
// "ver mais", and the button lives in a foot that never scrolls, under the part that does.
// The real measure is docs/testes-e2e/2026-12-17-fecho-da-licao/medir-fecho.cjs.
function closingViolations(reader: string): string[] {
  const broken: string[] = []
  const words = tagWith(reader, 'data-closing-words') ?? ''
  if (!/line-clamp-4/.test(words)) broken.push('the closing words are not clamped to four lines')
  const body = tagWith(reader, 'data-closing-body') ?? ''
  if (!['@4xl:flex-1', '@4xl:min-h-0', '@4xl:overflow-y-auto'].every((c) => body.includes(c))) {
    broken.push('the end card does not scroll above its foot')
  }
  const foot = tagWith(reader, 'data-closing-actions') ?? ''
  if (!foot.includes('@4xl:shrink-0')) broken.push('the foot with the next lesson can shrink out of view')
  const footAt = reader.indexOf('data-closing-actions')
  const nextAt = reader.indexOf('href={nextLessonUrl}', footAt)
  if (footAt < 0 || nextAt < 0) broken.push('the next lesson button is not in the foot')
  return broken
}

describe('the checker of the end card (golden case)', () => {
  it('flags the end card whose long closing words pushed the button out of view', () => {
    const before = `<section className="rise-in flex flex-col">
      <div className="mt-4">{lastWords.map((line) => <SaidLine line={line} />)}</div>
      <div className="mt-5"><Link href={nextLessonUrl}>{nextLabel}</Link></div>
    </section>`
    expect(closingViolations(before)).toHaveLength(4)
  })
})

describe('the end card keeps the next lesson in view', () => {
  it('clamps the closing words and keeps the button in a foot that does not scroll', () => {
    expect(closingViolations(read('components/chess/LessonReader.tsx'))).toEqual([])
  })
})

describe('the lesson fits the screen beside the board', () => {
  it('keeps every piece of the one-screen layout', () => {
    const sources: LessonSources = {
      page: read('app/(app)/lessons/[lessonId]/page.tsx'),
      reader: read('components/chess/LessonReader.tsx'),
      shell: read('components/layout/AppShell.tsx'),
    }
    expect(lessonFitsViolations(sources)).toEqual([])
  })
})
