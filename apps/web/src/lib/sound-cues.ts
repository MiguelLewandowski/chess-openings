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

// No two pages turn alike: a little longer or shorter, a little duller or brighter.
export function pageTurnVariation(random: () => number = Math.random): { duration: number; tone: number; gain: number } {
  return { duration: 0.27 + random() * 0.1, tone: 0.9 + random() * 0.2, gain: 0.85 + random() * 0.15 }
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
