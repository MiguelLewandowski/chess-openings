import type { PuzzleCard, PuzzleDaily, PuzzleNext } from '@chess-openings/domain'

export interface TrainingPuzzle {
  card: PuzzleCard
  daily: boolean
  href: string
}

// The puzzle on the training page: the day's until it is answered, then the student's next one.
// Both are the very puzzle the player page opens: the API hands out again the one still waiting.
// A source that fails leaves the page standing without it.
export async function trainingPuzzle(daily: () => Promise<PuzzleDaily | null>, next: () => Promise<PuzzleNext>): Promise<TrainingPuzzle | null> {
  const today = await daily().catch(() => null)
  if (today && today.result === null) return { card: today.puzzle, daily: true, href: '/treino/jogar?modo=diario' }
  const card = await next().then((n) => n.puzzle, () => null)
  return card && { card, daily: false, href: '/treino/jogar' }
}

const WEAK_NAMED = 3

// The themes the student misses most first, the others in their order; `weak` is the few to name.
export function themesByNeed(all: readonly string[], weakest: readonly string[]): { ordered: string[]; weak: string[] } {
  const weak = weakest.filter((theme) => all.includes(theme))
  return { ordered: [...weak, ...all.filter((theme) => !weak.includes(theme))], weak: weak.slice(0, WEAK_NAMED) }
}
