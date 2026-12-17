import type { SparringOutcome } from './sparring'

// When the page-turn and the mate sounds play. Pure, so the rules are tested without a browser;
// the synthesis lives in sound.ts.

// --- Turning a book's pages -------------------------------------------------------------------

export type PageTurnTrigger = 'tap' | 'hover' | 'focus'

export interface PageTurnRequest {
  trigger: PageTurnTrigger
  now: number
  // The row is moving by itself (the landing's cruise, a glide under a still pointer).
  automatic: boolean
  // The visitor has already clicked, tapped or typed on the page.
  interacted: boolean
  // What the speaker button saved: null when the visitor never chose.
  savedSetting: 'on' | 'off' | null
  // The landing is a shop window for visitors; the library is inside the app.
  place: 'landing' | 'library'
}

// A pointer sweeping a row of books must not sound like riffling a deck of cards.
export const PAGE_TURN_GAP_MS = 600

export function createPageTurnGate(gapMs = PAGE_TURN_GAP_MS) {
  let last = -Infinity
  return {
    allow(request: PageTurnRequest): boolean {
      if (request.automatic || request.savedSetting === 'off') return false
      if (request.trigger === 'hover') {
        if (!request.interacted) return false
        // A visitor who never chose hears only what they do on purpose.
        if (request.place === 'landing' && request.savedSetting !== 'on') return false
      }
      if (request.now - last < gapMs) return false
      last = request.now
      return true
    },
  }
}

// A thumb riffling through a book: a run of leaves slapping one after the other, the gaps
// shrinking as the thumb speeds up, softer towards the end, then the cover's flap. Times in
// seconds from the start; `band` is each leaf's pitch (the middle of its filter, in Hz).
export type RifflePreset = 'short' | 'medium' | 'long'

export interface Riffle {
  leaves: { at: number; gain: number; band: number }[]
  flapAt: number
  tone: number
  gain: number
}

const RIFFLES: Record<RifflePreset, { leaves: number; extra: number; from: number; to: number }> = {
  short: { leaves: 6, extra: 1, from: 0.36, to: 0.4 },
  medium: { leaves: 8, extra: 0, from: 0.44, to: 0.5 },
  long: { leaves: 9, extra: 1, from: 0.54, to: 0.6 },
}

// Each gap is 0.88 of the one before, give or take 10%.
const SPEED_UP = 0.88

export function riffleVariation(preset: RifflePreset, random: () => number = Math.random): Riffle {
  const shape = RIFFLES[preset]
  const count = shape.leaves + Math.min(shape.extra, Math.floor(random() * (shape.extra + 1)))
  const duration = shape.from + random() * (shape.to - shape.from)
  const tone = 0.9 + random() * 0.2
  const gaps: number[] = []
  for (let i = 0; i < count; i++) gaps.push(Math.pow(SPEED_UP, i) * (0.9 + random() * 0.2))
  const scale = duration / gaps.reduce((sum, gap) => sum + gap, 0)
  const leaves: Riffle['leaves'] = []
  let at = 0
  for (let i = 0; i < count; i++) {
    const fade = 1 - (0.55 * i) / Math.max(1, count - 1)
    leaves.push({ at, gain: fade * (0.85 + random() * 0.15), band: 720 * tone * (0.85 + random() * 0.3) })
    at += gaps[i] * scale
  }
  return { leaves, flapAt: duration, tone, gain: 0.85 + random() * 0.15 }
}

// --- Checkmate --------------------------------------------------------------------------------

// The end of a practised line: the reward chord, or the stronger one when the student's own move
// mates. A line that ends with the other side mating the student keeps the usual chord.
export function practiceFinishSound(lastMove: { san: string; isOpponentResponse: boolean }): 'mate' | 'complete' {
  return lastMove.san.includes('#') && !lastMove.isOpponentResponse ? 'mate' : 'complete'
}

export function sparringEndSound(outcome: SparringOutcome): 'mate' | 'game-end' {
  return outcome.result === 'win' && outcome.reason === 'checkmate' ? 'mate' : 'game-end'
}
