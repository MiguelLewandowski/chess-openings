import { describe, it, expect } from 'vitest'
import { safeNextPath } from '../safe-next-path'

describe('safeNextPath', () => {
  it('keeps a path inside the site', () => {
    expect(safeNextPath('/openings/defesa-francesa')).toBe('/openings/defesa-francesa')
  })

  it('falls back for anything that could leave the site', () => {
    expect(safeNextPath('//evil.example/x')).toBe('/openings')
    expect(safeNextPath('https://evil.example')).toBe('/openings')
    expect(safeNextPath('/openings?x=1')).toBe('/openings')
    expect(safeNextPath('/\\evil.example')).toBe('/openings')
    expect(safeNextPath(undefined)).toBe('/openings')
  })
})
