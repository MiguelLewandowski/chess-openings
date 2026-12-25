// The tactical themes a student can train on their own, by their Lichess key (the database tags
// each puzzle with them). In the order a beginner meets them: mate in one and the piece left
// hanging come before the skewer. Lichess has 60+ tags; the rest (phase, length, "crushing")
// describe a puzzle without being a pattern to learn.
export const PUZZLE_THEMES = [
  'mateIn1',
  'hangingPiece',
  'fork',
  'pin',
  'mateIn2',
  'backRankMate',
  'skewer',
  'discoveredAttack',
  'trappedPiece',
  'capturingDefender',
  'deflection',
  'promotion',
] as const

export type PuzzleTheme = (typeof PUZZLE_THEMES)[number]

export function isPuzzleTheme(value: string): value is PuzzleTheme {
  return (PUZZLE_THEMES as readonly string[]).includes(value)
}

// A theme that leaves some of its own puzzles out. Lichess tags "hanging piece" also on puzzles
// that end in mate: who asked to win a free piece would be looking for mate instead.
export const PUZZLE_THEME_LEAVES_OUT: Readonly<Partial<Record<PuzzleTheme, string>>> = { hangingPiece: 'mate' }

// Whether a puzzle, by its Lichess tags, trains the theme.
export function puzzleTrains(theme: PuzzleTheme, tags: readonly string[]): boolean {
  const leftOut = PUZZLE_THEME_LEAVES_OUT[theme]
  return tags.includes(theme) && !(leftOut !== undefined && tags.includes(leftOut))
}

export interface ThemeStats {
  theme: string
  attempts: number
  firstTryWins: number
  averagePuzzleRating: number
}

export interface ThemePerformance {
  theme: string
  attempts: number
  // Share solved on the first try, 0 to 1.
  successRate: number
  performance: number
}

export interface PuzzleThemeDashboard {
  weak: ThemePerformance[]
  strong: ThemePerformance[]
}

// The rule of the Lichess Puzzle Dashboard (lila, PuzzleDashboard.scala): a theme's performance
// weighs how hard its puzzles were and how many were solved on the first try.
export function themePerformance({ attempts, firstTryWins, averagePuzzleRating }: ThemeStats): number {
  if (attempts === 0) return 0
  return Math.round(averagePuzzleRating - 500 + (1000 * firstTryWins) / attempts)
}

const MIN_SHARE = 0.025
const MIN_EVIDENCE = 3
const MAX_LISTED = 8

// Weak: at least 3 misses and a performance below the student's overall one. Strong: at least
// 3 first-try wins and above it. A theme with under 2.5% of the attempts says nothing yet.
export function puzzleThemeDashboard(stats: readonly ThemeStats[], overall: ThemeStats): PuzzleThemeDashboard {
  if (overall.attempts === 0) return { weak: [], strong: [] }
  const overallPerformance = themePerformance(overall)
  const rows = stats
    .filter((s) => s.attempts / overall.attempts >= MIN_SHARE)
    .map((s) => ({ stats: s, row: toPerformance(s) }))

  const weak = rows
    .filter(({ stats: s, row }) => s.attempts - s.firstTryWins >= MIN_EVIDENCE && row.performance < overallPerformance)
    .map(({ row }) => row)
    .sort((a, b) => a.performance - b.performance)
    .slice(0, MAX_LISTED)
  const strong = rows
    .filter(({ stats: s, row }) => s.firstTryWins >= MIN_EVIDENCE && row.performance > overallPerformance)
    .map(({ row }) => row)
    .sort((a, b) => b.performance - a.performance)
    .slice(0, MAX_LISTED)
  return { weak, strong }
}

function toPerformance(s: ThemeStats): ThemePerformance {
  return { theme: s.theme, attempts: s.attempts, successRate: s.attempts > 0 ? s.firstTryWins / s.attempts : 0, performance: themePerformance(s) }
}
