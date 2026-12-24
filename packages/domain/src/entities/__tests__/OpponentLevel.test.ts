import { describe, expect, it } from 'vitest'
import { suggestOpponent, type LevelGame } from '../OpponentLevel'

const game = (level: string | null, outcome: LevelGame['outcome'], unaided = true): LevelGame => ({ level, outcome, unaided })

describe('suggestOpponent', () => {
  it('starts with the first opponent', () => {
    expect(suggestOpponent([])).toBe('l600')
    expect(suggestOpponent([game(null, 'win')])).toBe('l600')
  })

  it('never offers an opponent already beaten twice, even after easier games', () => {
    expect(suggestOpponent([game('l1000', 'win'), game('l1000', 'win')])).toBe('l1200')
    expect(suggestOpponent([game('l600', 'loss'), game('l1000', 'win'), game('l600', 'win'), game('l1000', 'win')])).toBe('l1200')
  })

  it('stays with the last opponent after one win, a draw or wins with help', () => {
    expect(suggestOpponent([game('l800', 'win'), game('l800', 'draw')])).toBe('l800')
    expect(suggestOpponent([game('l800', 'win', false), game('l800', 'win', false)])).toBe('l800')
  })

  it('goes one step down after two losses in a row', () => {
    expect(suggestOpponent([game('l800', 'loss'), game('l800', 'loss')])).toBe('l600')
    expect(suggestOpponent([game('l800', 'loss'), game('l800', 'win'), game('l800', 'loss')])).toBe('l800')
    expect(suggestOpponent([game('l1200', 'loss'), game('l1200', 'loss'), game('l1000', 'win'), game('l1000', 'win')])).toBe('l1000')
  })

  it('stops at both ends of the ladder', () => {
    expect(suggestOpponent([game('l400', 'loss'), game('l400', 'loss')])).toBe('l400')
    expect(suggestOpponent([game('l1600', 'win'), game('l1600', 'win')])).toBe('l1600')
  })
})
