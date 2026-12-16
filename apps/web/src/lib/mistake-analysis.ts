import { pickMistakes, type MistakeSourceGame } from '@chess-openings/domain'
import type { Evaluation } from './eval-bar'
import type { Candidate } from './sparring-bot'
import { candidatePlies, confirmMistake, gamePositions, platformEvaluations, type FoundMistake } from './mistake-finder'

// The engine as this analysis uses it (StockfishEngine in the browser, a fake in the tests).
export interface MistakeEngine {
  analyze(fen: string, options: { depth: number }): Promise<Evaluation | null>
  candidates(fen: string, options: { depth: number; multiPv: number }): Promise<Candidate[] | null>
}

export class EngineTimeoutError extends Error {
  constructor() {
    super('The engine did not answer in time.')
    this.name = 'EngineTimeoutError'
  }
}

// The in-browser engine can fail to start (wasm blocked, an old phone) or hang on a search; a
// search past its time stops the engine and fails the analysis instead of freezing the bar. The
// first search waits longer: it includes loading the engine.
export function withTimeouts(engine: MistakeEngine & { cancel(): void }, { firstMs, eachMs }: { firstMs: number; eachMs: number }): MistakeEngine {
  let first = true
  const timed = <T>(search: () => Promise<T>): Promise<T> => {
    const limit = first ? firstMs : eachMs
    first = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        engine.cancel()
        reject(new EngineTimeoutError())
      }, limit)
    })
    return Promise.race([search(), timeout]).finally(() => clearTimeout(timer))
  }
  return {
    analyze: (fen, options) => timed(() => engine.analyze(fen, options)),
    candidates: (fen, options) => timed(() => engine.candidates(fen, options)),
  }
}

// Time limits of a search: loading the engine and one search, then each search.
export const ENGINE_FIRST_MS = 30_000
export const ENGINE_SEARCH_MS = 15_000

// The budget per move: a quick pass over every position of a game without analysis (a few dozen
// milliseconds each), then a deeper look at the few moves that seem to lose a lot.
export const QUICK_DEPTH = 10
export const CLOSE_DEPTH = 14

export interface MistakeProgress {
  // Games looked at, out of all, and the cards found so far.
  gamesDone: number
  games: number
  found: number
}

export interface MistakeAnalysis {
  mistakes: FoundMistake[]
  // Stopped before the last game (the student asked, or left).
  stopped: boolean
}

// Looks for the student's mistakes game by game, newest first. `shouldStop` is asked between two
// engine searches, so the student can stop and keep what was found so far.
export async function findMistakes(
  games: readonly MistakeSourceGame[],
  engine: MistakeEngine,
  onProgress: (progress: MistakeProgress) => void,
  shouldStop: () => boolean = () => false,
): Promise<MistakeAnalysis> {
  const found: FoundMistake[] = []
  let gamesDone = 0
  const report = () => onProgress({ gamesDone, games: games.length, found: pickMistakes(found).length })
  report()

  for (const game of games) {
    if (shouldStop()) return { mistakes: pickMistakes(found), stopped: true }
    const positions = gamePositions(game.moves)
    if (positions) {
      let evaluations = platformEvaluations(game.evals, positions)
      if (!evaluations) {
        evaluations = []
        for (const fen of positions.fens) {
          if (shouldStop()) return { mistakes: pickMistakes(found), stopped: true }
          evaluations.push(await engine.analyze(fen, { depth: QUICK_DEPTH }))
        }
        if (positions.endsInMate) evaluations[evaluations.length - 1] ??= { kind: 'mate', winner: positions.fens.length % 2 === 0 ? 'white' : 'black', moves: 0 }
      }
      for (const candidate of candidatePlies(game.playerColor, evaluations)) {
        if (shouldStop()) return { mistakes: pickMistakes(found), stopped: true }
        const best = await engine.candidates(positions.fens[candidate.ply], { depth: CLOSE_DEPTH, multiPv: 2 })
        const mistake = best ? confirmMistake(game, positions, candidate, best) : null
        if (mistake) found.push(mistake)
      }
    }
    gamesDone += 1
    report()
  }
  return { mistakes: pickMistakes(found), stopped: false }
}
