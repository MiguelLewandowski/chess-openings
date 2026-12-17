import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The owner's report (17/12/2026): on /treino a big blank area opened on the left, and the content
// came back further down. Cause: the margin column (puzzle of the day, mistakes, safety, quick mode)
// is much taller than the short opening section beside it, and the sections that followed (weak
// themes, theme list, openings) sat below the whole two-column grid. The fix keeps those sections in
// the main column, beside the margin, the way the dashboard (/painel) already does. The real measure
// is the browser check in docs/testes-e2e/2026-12-17-treino-espaco-em-branco/medir-vao.mjs; this locks
// the layout that makes it true.

const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (path: string) => readFileSync(`${SRC}/${path}`, 'utf8')

// The opening tag of the first element whose source contains `marker`.
function tagWith(source: string, marker: string): string | null {
  const at = source.indexOf(marker)
  if (at < 0) return null
  const start = source.lastIndexOf('<', at)
  const end = source.indexOf('>', at)
  return source.slice(start, end + 1)
}

function trainingColumnsViolations(page: string): string[] {
  const broken: string[] = []
  const grid = tagWith(page, 'grid-cols-[minmax(0,1fr)_') ?? ''
  const breakpoint = /(@?\w+):grid-cols-\[minmax\(0,1fr\)_/.exec(grid)?.[1]
  if (!breakpoint) return ['the page has no main column beside a margin']
  if (!grid.includes(`${breakpoint}:grid-rows-[auto_1fr]`)) broken.push('the grid has no second row for the main column')
  const aside = tagWith(page, '<aside') ?? ''
  if (!aside.includes(`${breakpoint}:row-span-2`) || !aside.includes(`${breakpoint}:col-start-2`)) {
    broken.push('the margin does not run beside both rows of the main column')
  }
  const rest = tagWith(page, 'data-training-more') ?? ''
  if (!rest.includes(`${breakpoint}:col-start-1`) || !rest.includes(`${breakpoint}:row-start-2`)) {
    broken.push('the sections after the opening do not sit in the main column')
  }
  // Each section must be a direct child of that wrapper: after its opening tag, with no element
  // closed in between (a closed </div> would mean the wrapper, or the grid, already ended).
  const restAt = page.indexOf('data-training-more')
  for (const section of ['<WeakThemes', '<Themes', '<Openings']) {
    const at = page.indexOf(section)
    if (restAt < 0 || at < restAt || page.slice(restAt, at).includes('</div>')) {
      broken.push(`${section.slice(1)} is drawn below the two columns`)
    }
  }
  return broken
}

describe('the checker (golden case)', () => {
  it('flags the layout that left the blank area on /treino', () => {
    const before = `
      <div className="grid grid-cols-1 gap-x-12 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="treino" className="min-w-0">...</section>
        <aside className="min-w-0 flex flex-col gap-8 @4xl:border-l">...</aside>
      </div>
      <WeakThemes overview={overview} t={messages} />
      <Themes t={messages} />
      <Openings overview={overview} t={messages} />`
    expect(trainingColumnsViolations(before)).toEqual([
      'the grid has no second row for the main column',
      'the margin does not run beside both rows of the main column',
      'the sections after the opening do not sit in the main column',
      'WeakThemes is drawn below the two columns',
      'Themes is drawn below the two columns',
      'Openings is drawn below the two columns',
    ])
  })
})

describe('the training page keeps its sections beside the margin', () => {
  it('has no blank column under the opening section', () => {
    expect(trainingColumnsViolations(read('app/(app)/treino/page.tsx'))).toEqual([])
  })
})
