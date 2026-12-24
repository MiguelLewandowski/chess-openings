import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { glossarySegments, glossaryTerm, hasGlossary, loadGlossary, onGlossary, placeTip } from '@/lib/glossary'

describe('loadGlossary', () => {
  afterEach(() => vi.doUnmock('@chess-openings/domain/glossary/glossary.pt'))

  it('leaves the text whole until the glossary of its language arrives, then says so', async () => {
    const arrived = vi.fn()
    const stop = onGlossary(arrived)
    expect(glossarySegments('Pressão na coluna semiaberta.', 'pt')).toEqual([{ kind: 'text', text: 'Pressão na coluna semiaberta.' }])
    await loadGlossary('pt')
    expect(arrived).toHaveBeenCalledTimes(1)
    expect([hasGlossary('pt'), hasGlossary('en')]).toEqual([true, false])
    stop()
  })

  it('never fails: a file that does not come leaves the text plain, and the next comment asks again', async () => {
    vi.resetModules()
    vi.doMock('@chess-openings/domain/glossary/glossary.pt', () => {
      throw new Error('offline')
    })
    const fresh = await import('@/lib/glossary')
    await expect(fresh.loadGlossary('pt')).resolves.toBeUndefined()
    expect(fresh.hasGlossary('pt')).toBe(false)
    vi.doUnmock('@chess-openings/domain/glossary/glossary.pt')
    await fresh.loadGlossary('pt')
    expect(fresh.hasGlossary('pt')).toBe(true)
  })
})

describe('glossarySegments', () => {
  beforeAll(() => Promise.all([loadGlossary('pt'), loadGlossary('en'), loadGlossary('es')]))

  it('marks the concepts of a lesson comment with the Portuguese glossary', () => {
    expect(glossarySegments('Pressão na coluna semiaberta.', 'pt')).toEqual([
      { kind: 'text', text: 'Pressão na ' },
      { kind: 'term', text: 'coluna semiaberta', termId: 'half-open-file' },
      { kind: 'text', text: '.' },
    ])
  })

  it('marks the concepts with the glossary of the language given', () => {
    expect(glossarySegments('Pressure on the half-open file.', 'en')).toEqual([
      { kind: 'text', text: 'Pressure on the ' },
      { kind: 'term', text: 'half-open file', termId: 'half-open-file' },
      { kind: 'text', text: '.' },
    ])
    expect(glossarySegments('Presión en la columna semiabierta.', 'es')).toEqual([
      { kind: 'text', text: 'Presión en la ' },
      { kind: 'term', text: 'columna semiabierta', termId: 'half-open-file' },
      { kind: 'text', text: '.' },
    ])
  })

  it('does not mark a Portuguese term in an English text', () => {
    expect(glossarySegments('coluna semiaberta', 'en')).toEqual([{ kind: 'text', text: 'coluna semiaberta' }])
  })
})

describe('glossaryTerm', () => {
  it('finds a concept by id, and nothing for an unknown id', () => {
    expect(glossaryTerm('half-open-file', 'pt')?.term).toBe('coluna semiaberta')
    expect(glossaryTerm('half-open-file', 'en')?.term).toBe('half-open file')
    expect(glossaryTerm('half-open-file', 'es')?.term).toBe('columna semiabierta')
    expect(glossaryTerm('nope', 'en')).toBeUndefined()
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
