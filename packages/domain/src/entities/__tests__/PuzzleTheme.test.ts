import { describe, it, expect } from 'vitest'
import { PUZZLE_THEMES, isPuzzleTheme, puzzleThemeDashboard, puzzleTrains, themePerformance, type ThemeStats } from '../PuzzleTheme'

describe('isPuzzleTheme', () => {
  it('should accept the themes of the catalog and refuse the rest', () => {
    expect(isPuzzleTheme('fork')).toBe(true)
    expect(isPuzzleTheme('mateIn1')).toBe(true)
    expect(isPuzzleTheme('short')).toBe(false)
    expect(isPuzzleTheme('<script>')).toBe(false)
  })

  it('should start the catalog with the themes a beginner needs first', () => {
    expect(PUZZLE_THEMES.slice(0, 3)).toEqual(['mateIn1', 'hangingPiece', 'fork'])
  })
})

describe('puzzleTrains', () => {
  it('should leave mates out of hanging pieces, and only there', () => {
    expect(puzzleTrains('hangingPiece', ['hangingPiece', 'advantage'])).toBe(true)
    expect(puzzleTrains('hangingPiece', ['hangingPiece', 'mate', 'mateIn1'])).toBe(false)
    expect(puzzleTrains('fork', ['fork', 'mate', 'mateIn2'])).toBe(true)
    expect(puzzleTrains('fork', ['pin'])).toBe(false)
  })
})

describe('themePerformance', () => {
  it('should follow the Lichess dashboard: average puzzle rating - 500 + 1000 x first-try share', () => {
    expect(themePerformance({ theme: 'fork', attempts: 10, firstTryWins: 7, averagePuzzleRating: 900 })).toBe(900 - 500 + 700)
  })
})

describe('puzzleThemeDashboard', () => {
  const overall = { theme: 'all', attempts: 100, firstTryWins: 70, averagePuzzleRating: 800 } as const
  const stats: ThemeStats[] = [
    { theme: 'fork', attempts: 20, firstTryWins: 8, averagePuzzleRating: 800 },
    { theme: 'pin', attempts: 20, firstTryWins: 19, averagePuzzleRating: 800 },
    { theme: 'mateIn1', attempts: 30, firstTryWins: 21, averagePuzzleRating: 800 },
    // Two mistakes are too few to call it weak.
    { theme: 'skewer', attempts: 4, firstTryWins: 2, averagePuzzleRating: 700 },
    // Under 2.5% of the attempts: not enough to say anything.
    { theme: 'promotion', attempts: 2, firstTryWins: 0, averagePuzzleRating: 800 },
  ]

  it('should list as weak a theme with 3+ misses below the overall performance', () => {
    const { weak } = puzzleThemeDashboard(stats, overall)
    expect(weak.map((t) => t.theme)).toEqual(['fork'])
  })

  it('should list as strong a theme with 3+ first-try wins above the overall performance', () => {
    const { strong } = puzzleThemeDashboard(stats, overall)
    expect(strong.map((t) => t.theme)).toEqual(['pin'])
  })

  it('should show nothing before the student has played', () => {
    expect(puzzleThemeDashboard([], { theme: 'all', attempts: 0, firstTryWins: 0, averagePuzzleRating: 0 })).toEqual({ weak: [], strong: [] })
  })

  it('should give each listed theme its first-try share', () => {
    const { weak } = puzzleThemeDashboard(stats, overall)
    expect(weak[0]).toMatchObject({ theme: 'fork', attempts: 20, successRate: 0.4 })
  })
})
