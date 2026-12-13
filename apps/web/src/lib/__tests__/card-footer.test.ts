import { describe, it, expect } from 'vitest'
import { footerLayout, shortLink, titleSize } from '../card-footer'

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

describe('titleSize', () => {
  const SIZES = [76, 68, 64, 60, 56]

  it('keeps the large title when it fits above the board (a lesson)', () => {
    expect(titleSize('Você perde a Francesa no terceiro lance.', 936, 204, SIZES)).toBe(76)
  })

  it("shrinks a long strength headline so it does not run into the board (gothamchess's Trompowsky)", () => {
    const size = titleSize('Com o Ataque Trompowsky, você faz 2,7 pontos a mais do que o rating previa.', 936, 204, SIZES)
    expect(size).toBeLessThan(76)
    expect(size).toBeGreaterThanOrEqual(56)
  })

  it('stops at the smallest size when nothing fits', () => {
    expect(titleSize('x'.repeat(500), 936, 204, SIZES)).toBe(56)
  })
})
