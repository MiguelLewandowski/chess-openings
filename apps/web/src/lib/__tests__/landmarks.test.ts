import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Who uses a screen reader jumps to <main>, past the menu. These files draw the outside of the
// app's screens, and a plain <div> there leaves the screen without one.
const FRAMES = [
  'app/(app)/ajustes/page.tsx',
  'app/(app)/openings/page.tsx',
  'app/(app)/openings/[slug]/CourseNotebook.tsx',
  'app/(app)/painel/page.tsx',
  'app/(app)/profile/page.tsx',
  'app/(app)/repertorio/page.tsx',
  'app/(app)/trilha/page.tsx',
  'app/repertorio/visita/page.tsx',
  'components/layout/Page.tsx',
  'components/notebook/BoardSheet.tsx',
  'components/notebook/MessageSheet.tsx',
]

describe('the main landmark', () => {
  it.each(FRAMES)('%s has one', (file) => {
    expect(readFileSync(join(__dirname, '../..', file), 'utf8').match(/<main\s/g)).toHaveLength(1)
  })
})
