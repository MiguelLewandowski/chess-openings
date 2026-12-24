import { describe, expect, it } from 'vitest'
import { OPENING_STARTS } from '@chess-openings/domain'
import { fenAfter, openingGameHref, playBackLink } from '../sparring'

const ENGLISH: Record<string, string> = { C: 'N', T: 'R', D: 'Q', R: 'K' }
const every = [...OPENING_STARTS].flatMap(([slug, { color, lines }]) => Object.entries(lines).map(([branch, line]) => ({ slug, color, branch, line })))

describe('the positions each course starts a game from', () => {
  it.each(every)('$slug, $branch: legal, on its branch, with the opponent to move', ({ color, branch, line }) => {
    expect(fenAfter(line)?.split(' ')[1]).toBe(color === 'white' ? 'b' : 'w')
    const [, number, dots, move] = /^(\d+)(\.+)(.+)$/.exec(branch) as RegExpExecArray
    const ply = (Number(number) - 1) * 2 + (dots === '...' ? 1 : 0)
    expect(line[ply]).toBe(move.replace(/^[CTDR]/, (piece) => ENGLISH[piece]))
    // The reply that opens the branch and the student's answer, no more.
    expect(line).toHaveLength(ply + 2)
  })

  it('covers the five opening courses', () => {
    expect(OPENING_STARTS.size).toBe(5)
  })
})

describe('the link that starts the game', () => {
  it('names the course and the lesson it came from', () => {
    expect(openingGameHref('sistema-londres')).toBe('/play/abertura/sistema-londres')
    expect(openingGameHref('sistema-londres', 'abc')).toBe('/play/abertura/sistema-londres?licao=abc')
    expect(openingGameHref('finais-de-torre-classicos')).toBeNull()
  })

  it('leads back to the course, and never outside the app', () => {
    expect(playBackLink('/openings/sistema-londres')).toEqual({ href: '/openings/sistema-londres', target: 'course' })
    expect(playBackLink('/openings/../admin').target).toBe('openings')
    expect(playBackLink('//evil.example').target).toBe('openings')
  })
})
