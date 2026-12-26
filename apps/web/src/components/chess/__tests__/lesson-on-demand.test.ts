import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// The page of memory and the lesson's end are fetched while the student plays the line (see
// LessonSession). One plain import of their files from what the lesson opens with, a type aside,
// would put them back in the first load of the lesson and of the landing.
const LATER = ['LessonReader', 'MemorySheet', 'LessonEnd', 'PawnWalk', 'LessonOffer', 'PlayAlongMore', 'PlanSheet', 'Otherwise']
const src = path.resolve(__dirname, '../../..')

describe('what a lesson only needs after the line', () => {
  it('is imported by nothing it opens with', () => {
    const importers = globSync('**/*.{ts,tsx}', { cwd: src, exclude: (name) => String(name).endsWith('__tests__') })
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => !LATER.includes(path.basename(file, '.tsx')))
      .filter((file) => new RegExp(`^(?:import|export) (?!type )[^'"]*from ['"][^'"]*/(?:${LATER.join('|')})['"]`, 'm').test(readFileSync(path.join(src, file), 'utf8').replace(/\r/g, '')))
    // The lesson's page draws the start of a review on the server: only a review fetches that file.
    expect(importers).toEqual(['app/(app)/lessons/[lessonId]/page.tsx'])
  })
})
