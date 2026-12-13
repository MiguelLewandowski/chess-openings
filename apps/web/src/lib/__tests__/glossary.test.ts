import { describe, expect, it } from 'vitest'
import { glossarySegments, glossaryTerm, placeTip } from '@/lib/glossary'

describe('glossarySegments', () => {
  it('marks the concepts of a lesson comment with the Portuguese glossary', () => {
    expect(glossarySegments('Pressão na coluna semiaberta.')).toEqual([
      { kind: 'text', text: 'Pressão na ' },
      { kind: 'term', text: 'coluna semiaberta', termId: 'half-open-file' },
      { kind: 'text', text: '.' },
    ])
  })
})

describe('glossaryTerm', () => {
  it('finds a concept by id, and nothing for an unknown id', () => {
    expect(glossaryTerm('half-open-file')?.term).toBe('coluna semiaberta')
    expect(glossaryTerm('nope')).toBeUndefined()
  })
})

describe('placeTip', () => {
  const viewport = { width: 390, height: 800 }
  const tip = { width: 280, height: 100 }

  it('opens above the term, centered on it, when there is room', () => {
    const anchor = { top: 400, bottom: 424, left: 150, right: 230 }
    expect(placeTip(anchor, tip, viewport)).toEqual({ top: 400 - 6 - 100, left: 190 - 140, side: 'above' })
  })

  it('opens below the term when it would leave the top of the screen', () => {
    const anchor = { top: 60, bottom: 84, left: 150, right: 230 }
    expect(placeTip(anchor, tip, viewport)).toEqual({ top: 84 + 6, left: 50, side: 'below' })
  })

  it('stays inside the screen sideways on a phone', () => {
    expect(placeTip({ top: 400, bottom: 424, left: 0, right: 40 }, tip, viewport).left).toBe(8)
    expect(placeTip({ top: 400, bottom: 424, left: 350, right: 390 }, tip, viewport).left).toBe(390 - 8 - 280)
  })
})
