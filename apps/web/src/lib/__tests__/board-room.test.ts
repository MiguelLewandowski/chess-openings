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
  css: string
  body: string
  puzzle: string
}

const number = (match: RegExpMatchArray | null) => (match ? Number(match[1]) : Number.POSITIVE_INFINITY)

function roomViolations({ css, body, puzzle }: Sources): string[] {
  const broken: string[] = []
  // On a computer: the window minus the margins, and the page's column beside the board.
  if (number(css.match(/--side: min\(max\(280px, var\(--board-pref, 100000px\)\), 100cqh - ([\d.]+)px,/)) > 32) broken.push('the lesson reserves more than 32px of height around the board')
  if (number(css.match(/grid-template-columns: var\(--side\) ([\d.]+)px/)) > 20) broken.push('the lesson gap between board and page is over 20px')
  if (number(css.match(/minmax\(([\d.]+)px, [\d.]+px\)/)) > 364) broken.push('the lesson page asks for more than 364px')
  if (!/compact \? '[^']*lg:px-4[^']*lg:py-4/.test(body)) broken.push('the board screens keep the wide page padding')
  if (!/--drill-board:min\([^\]]*100dvh[^\]]*100cqw/.test(puzzle)) broken.push('the puzzle board is not sized by min(height, width left)')
  if (number(puzzle.match(/minmax\(([\d.]+)rem,/)) > 22) broken.push('the puzzle panel asks for more than 22rem')
  return broken
}

describe('the checker (golden case)', () => {
  it('flags the layout the owner found too loose', () => {
    const before: Sources = {
      css: '--side: min(max(280px, var(--board-pref, 100000px)), 100cqh - 80px, 100cqw - 480px); grid-template-columns: var(--side) 24px minmax(384px, 580px);',
      body: "compact ? 'py-3 sm:py-6' : 'py-6 sm:py-8'",
      puzzle: '<div className="grid @4xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] @4xl:gap-10">',
    }
    expect(roomViolations(before)).toHaveLength(6)
  })
})

describe('the board takes the room around it', () => {
  it('keeps the tight margins on the lesson, the page body and the puzzles', () => {
    const sources: Sources = {
      css: read('components/chess/lesson.css'),
      body: read('components/layout/Page.tsx'),
      puzzle: read('components/drill/DrillStage.tsx'),
    }
    expect(roomViolations(sources)).toEqual([])
  })

  it.each(['puzzle/PuzzleStage', 'safety/SafetyTrainer', 'coordinates/CoordinateDrill', 'coordinates/ReadTheBoard'])('gives %s the same stage', (file) => {
    expect(read(`components/${file}.tsx`)).toContain('<DrillStage')
  })
})
