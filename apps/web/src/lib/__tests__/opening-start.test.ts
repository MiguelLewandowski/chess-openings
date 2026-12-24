import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { OPENING_STARTS, openingStart } from '@chess-openings/domain'
import { openingGameHref, playBackLink } from '../sparring'

describe('the position each course starts a game from', () => {
  it.each([...OPENING_STARTS])('%s: its moves lead to its position, with the opponent to move', (_slug, start) => {
    const chess = new Chess()
    for (const san of start.line) expect(chess.move(san).san).toBe(san)
    // En passant is written differently by each library; the rest must match.
    const key = (fen: string) => fen.split(' ').slice(0, 3).join(' ')
    expect(key(start.fen)).toBe(key(chess.fen()))
    expect(new Chess(start.fen).turn()).toBe(start.color === 'white' ? 'b' : 'w')
  })

  it('has the five opening courses and nothing for the others', () => {
    expect(OPENING_STARTS.size).toBe(5)
    expect(openingStart('finais-de-torre-classicos')).toBeNull()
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
