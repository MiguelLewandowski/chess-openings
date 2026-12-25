import { beforeAll, describe, expect, it } from 'vitest'
import { missingAreas, screenAreas } from './client-areas'

describe('the texts each screen sends to its Client Components', () => {
  let found: ReturnType<typeof screenAreas>
  // The compiler reads the whole app once: some ten seconds.
  beforeAll(() => {
    found = screenAreas()
  }, 180_000)

  it('include every area they read', () => {
    const missing = found.screens.map(missingAreas).filter((message) => message !== null)
    if (missing.length > 0) throw new Error(`\n\n${missing.join('\n\n')}\n`)
  })

  it('are found at all: the lesson on the landing reads its own', () => {
    const landing = found.screens.find(({ screen }) => screen === 'app/page.tsx')
    expect([...(landing?.needed.keys() ?? [])]).toEqual(expect.arrayContaining(['chess', 'home', 'lesson']))
  })

  it('say what to write when one is missing', () => {
    const needed = new Map([['pawn', 'components/ui/PawnFile.tsx']])
    const known = missingAreas({ screen: 'app/quiz/page.tsx', needed, provided: new Set(['quiz']), sender: { file: 'app/quiz/layout.tsx', areas: ['quiz'] } })
    expect(known).toContain('area "pawn", read by src/components/ui/PawnFile.tsx')
    expect(known).toContain("In src/app/quiz/layout.tsx, the line becomes:\n    <ClientMessages areas={['pawn', 'quiz']}>")
    expect(missingAreas({ screen: 'app/novo/page.tsx', needed, provided: new Set(), sender: null })).toContain('Create src/app/novo/layout.tsx with:')
  })

  // A course in another language reads its texts from the frame, never half of them from the interface's.
  it('come whole from the frame of a course in another language', () => {
    const pages = found.screens.filter(({ screen }) => /^app\/\(app\)\/(lessons|openings)\/\[\w+\]\/page\.tsx$/.test(screen))
    expect(pages).toHaveLength(2)
    const sender = { file: 'components/chess/CourseScreenFrame.tsx', areas: [...found.courseFrame] }
    // The lesson sends the assistant's itself, in the language of the course, and only when it is on.
    const provided = new Set([...found.courseFrame, 'assistant'])
    const missing = pages.map((page) => missingAreas({ ...page, provided, sender })).filter((message) => message !== null)
    if (missing.length > 0) throw new Error(`\n\n${missing.join('\n\n')}\n`)
  })
})
