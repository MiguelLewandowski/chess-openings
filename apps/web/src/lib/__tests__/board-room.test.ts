import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The owner's ask (17/12/2026, after trying the handle): at its largest the board still sat far
// from everything around it. "Not glued, but use the space better." The room around the board on
// a computer is now: 16px from the window's edges, 20px to the panel beside it, nothing reserved
// under it (the lesson's caption moved beside it, into the page), a panel of at least 22rem.
// The real measure is docs/testes-e2e/2026-12-17-tabuleiro-mais-espaco/medir-espaco.cjs (board
// side and margins at 1280x720, 1440x900 and 1920x1080, page never scrolls); this locks the
// pieces of the layout that give it, so widening one margin again fails here first.

const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (path: string) => readFileSync(`${SRC}/${path}`, 'utf8')

interface Sources {
  page: string
  reader: string
  body: string
  puzzle: string
}

// The opening tag of the first element carrying `attribute`, with its classes.
function tagWith(source: string, attribute: string): string {
  const at = source.indexOf(attribute)
  if (at < 0) return ''
  return source.slice(source.lastIndexOf('<', at), source.indexOf('>', at) + 1)
}

const number = (match: RegExpMatchArray | null) => (match ? Number(match[1]) : Number.POSITIVE_INFINITY)

function roomViolations({ page, reader, body, puzzle }: Sources): string[] {
  const broken: string[] = []
  const sheet = tagWith(page, 'data-lesson-sheet')
  // Desktop (lg) board height: the window minus the body's padding and the notice, nothing else.
  const reserved = number(sheet.match(/\[--lesson-board:min\(max\(280px,var\(--board-pref,100000px\)\),calc\(100dvh-([\d.]+)rem-var\(--lesson-notice,0px\)\),/))
  if (reserved > 2) broken.push('the lesson reserves more than 2rem of height around the board')
  if (number(sheet.match(/minmax\(([\d.]+)rem,1fr\)/)) > 22) broken.push('the lesson panel asks for more than 22rem')
  if (number(sheet.match(/@4xl:gap-(\d+)\b/)) > 5) broken.push('the lesson gap between board and panel is over 20px')
  // The engine's verdict lives in the page (folded under "Ver mais"), never in a row under the board.
  if (!/<DiagramCaption\b/.test(reader) || /<DiagramCaption\b/.test(page)) broken.push('the diagram caption still takes a row under the board')
  if (!/compact \? '[^']*lg:px-4[^']*lg:py-4/.test(body)) broken.push('the board screens keep the wide page padding')
  if (!/--drill-board:min\([^\]]*100dvh[^\]]*100cqw/.test(puzzle)) broken.push('the puzzle board is not sized by min(height, width left)')
  if (number(puzzle.match(/minmax\(([\d.]+)rem,/)) > 22) broken.push('the puzzle panel asks for more than 22rem')
  return broken
}

describe('the checker (golden case)', () => {
  it('flags the layout the owner found too loose', () => {
    const before: Sources = {
      page: '<div data-lesson-sheet className="[--lesson-board:min(max(280px,var(--board-pref,100000px)),calc(100dvh-3rem-var(--lesson-notice,0px)-2rem),calc(100cqw-24rem-1.5rem))] @4xl:grid-cols-[var(--lesson-board)_minmax(24rem,1fr)] @4xl:gap-6">',
      reader: '<CurrentMove move={current} />',
      body: "compact ? 'py-3 sm:py-6' : 'py-6 sm:py-8'",
      puzzle: '<div className="grid @4xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] @4xl:gap-10">',
    }
    expect(roomViolations(before)).toHaveLength(7)
  })
})

describe('the board takes the room around it', () => {
  it('keeps the tight margins on the lesson, the page body and the puzzles', () => {
    const sources: Sources = {
      page: read('app/(app)/lessons/[lessonId]/page.tsx'),
      reader: read('components/chess/LessonReader.tsx'),
      body: read('components/layout/Page.tsx'),
      puzzle: read('components/drill/DrillStage.tsx'),
    }
    expect(roomViolations(sources)).toEqual([])
  })

  it.each(['puzzle/PuzzleStage', 'safety/SafetyTrainer', 'coordinates/CoordinateDrill', 'coordinates/ReadTheBoard'])('gives %s the same stage', (file) => {
    expect(read(`components/${file}.tsx`)).toContain('<DrillStage')
  })
})
