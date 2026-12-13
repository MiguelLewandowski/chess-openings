import { describe, it, expect } from 'vitest'
import { loginPathFor, safeNextPath } from '../safe-next-path'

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

  it('uses the fallback it is given', () => {
    expect(safeNextPath(null, '/profile')).toBe('/profile')
    expect(safeNextPath('', '/profile')).toBe('/profile')
  })
})

describe('loginPathFor', () => {
  it('sends the visitor to login carrying the page they asked for', () => {
    expect(loginPathFor('/openings/caro-kann-variante-das-trocas')).toBe(
      '/login?next=%2Fopenings%2Fcaro-kann-variante-das-trocas',
    )
  })

  it('drops a destination that is not a safe internal path', () => {
    expect(loginPathFor('//evil.example')).toBe('/login')
    expect(loginPathFor(null)).toBe('/login')
    expect(loginPathFor(undefined)).toBe('/login')
  })
})
