import { beforeAll, describe, expect, it } from 'vitest'
import { screenAreas } from './client-areas'

describe('the texts each screen sends to its Client Components', () => {
  let found: ReturnType<typeof screenAreas>
  // The compiler reads the whole app once: some ten seconds.
  beforeAll(() => {
    found = screenAreas()
  }, 180_000)

  it('include every area they read (else, add it to the <ClientMessages> of that page or layout)', () => {
    const missing = found.screens.flatMap(({ screen, needed, provided }) =>
      [...needed].filter(([area]) => !provided.has(area)).map(([area, reader]) => `${screen} does not send "${area}", read by ${reader}`),
    )
    expect(missing).toEqual([])
  })

  it('are found at all: the lesson on the landing reads its own', () => {
    const landing = found.screens.find(({ screen }) => screen === 'app/page.tsx')
    expect([...(landing?.needed.keys() ?? [])]).toEqual(expect.arrayContaining(['chess', 'home', 'lesson']))
  })

  // A course in another language reads its texts from the frame, never half of them from the interface's.
  it('come whole from the frame of a course in another language', () => {
    for (const page of ['app/(app)/lessons/[lessonId]/page.tsx', 'app/(app)/openings/[slug]/page.tsx']) {
      const { needed } = found.screens.find(({ screen }) => screen === page)!
      expect([...needed.keys()].filter((area) => !found.courseFrame.has(area)), page).toEqual([])
    }
  })
})
