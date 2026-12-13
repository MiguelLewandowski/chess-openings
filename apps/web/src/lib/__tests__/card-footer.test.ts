import { describe, it, expect } from 'vitest'
import { footerLayout, shortLink } from '../card-footer'

const LEFT = 'Diagnóstico de aberturas da Casa Philidor'

describe('shortLink', () => {
  it('keeps host and path, without protocol or trailing slash', () => {
    expect(shortLink('https://app-production-4d47.up.railway.app', '/diagnostico/lichess/EricRosen')).toBe(
      'app-production-4d47.up.railway.app/diagnostico/lichess/EricRosen',
    )
    expect(shortLink('http://localhost:3100/', '/en/diagnostico/chesscom/gothamchess')).toBe('localhost:3100/en/diagnostico/chesscom/gothamchess')
  })
})

describe('footerLayout', () => {
  it('keeps one line when both texts fit side by side', () => {
    expect(footerLayout(LEFT, 'faça o seu em localhost:3100/diagnostico/x/ab', 936, 22)).toEqual({ stacked: false, rightSize: 22 })
  })

  it('golden: the production address does not fit beside the left text, so the footer breaks in two lines', () => {
    const right = 'faça o seu em app-production-4d47.up.railway.app/diagnostico/lichess/EricRosen'
    expect(footerLayout(LEFT, right, 936, 22)).toEqual({ stacked: true, rightSize: 22 })
  })

  it('shrinks the address when even a line of its own is too short', () => {
    const right = `faça o seu em app-production-4d47.up.railway.app/diagnostico/chesscom/${'a'.repeat(40)}`
    const layout = footerLayout(LEFT, right, 936, 22)
    expect(layout.stacked).toBe(true)
    expect(layout.rightSize).toBeLessThan(22)
    expect(layout.rightSize).toBeGreaterThanOrEqual(14)
  })
})
