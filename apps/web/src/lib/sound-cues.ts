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

// A thumb riffling through a book, as it sounds up close: each leaf slipping off the thumb is a
// dry click (the edge snapping free) and a short slide of paper on paper; under the whole run the
// thumb drags along the edge; at the end the pile settles with a muffled tap. The thumb speeds up
// (each gap shorter than the one before) and lets go more softly towards the end, and no two
// leaves are alike. Times in seconds from the start, pitches in Hz (the middle of each filter).
// Three books: thick book paper, a pocket edition (thin, quick, light) and a big hardcover
// (fewer, heavier leaves and a deeper settle).
export type RifflePreset = 'thick' | 'pocket' | 'hardcover'

export interface Riffle {
  leaves: { at: number; gain: number; click: number; slide: number; slideLength: number }[]
  drag: { band: number; level: number }
  settle: { at: number; length: number; band: number; gain: number }
}

interface Book {
  leaves: number
  extra: number
  run: [number, number]
  click: number
  slide: number
  slideLength: [number, number]
  drag: { band: number; level: number }
  settle: { length: [number, number]; band: number; gain: number }
}

const BOOKS: Record<RifflePreset, Book> = {
  thick: {
    leaves: 8,
    extra: 1,
    run: [0.4, 0.44],
    click: 950,
    slide: 560,
    slideLength: [0.03, 0.045],
    drag: { band: 420, level: 0.05 },
    settle: { length: [0.08, 0.1], band: 340, gain: 0.55 },
  },
  pocket: {
    leaves: 9,
    extra: 1,
    run: [0.4, 0.42],
    click: 1150,
    slide: 680,
    slideLength: [0.015, 0.025],
    drag: { band: 520, level: 0.035 },
    settle: { length: [0.065, 0.075], band: 420, gain: 0.4 },
  },
  hardcover: {
    leaves: 7,
    extra: 1,
    run: [0.44, 0.48],
    click: 850,
    slide: 470,
    slideLength: [0.04, 0.055],
    drag: { band: 360, level: 0.06 },
    settle: { length: [0.09, 0.11], band: 280, gain: 0.7 },
  },
}

// Each gap is 0.88 of the one before, give or take 10%.
const SPEED_UP = 0.88

export function riffleVariation(preset: RifflePreset, random: () => number = Math.random): Riffle {
  const book = BOOKS[preset]
  const between = ([low, high]: [number, number]) => low + random() * (high - low)
  const count = book.leaves + Math.min(book.extra, Math.floor(random() * (book.extra + 1)))
  const run = between(book.run)
  const tone = 0.94 + random() * 0.12
  const gaps: number[] = []
  for (let i = 0; i < count; i++) gaps.push(Math.pow(SPEED_UP, i) * (0.9 + random() * 0.2))
  const scale = run / gaps.reduce((sum, gap) => sum + gap, 0)
  const leaves: Riffle['leaves'] = []
  let at = 0
  for (let i = 0; i < count; i++) {
    const fade = 1 - (0.55 * i) / Math.max(1, count - 1)
    leaves.push({
      at,
      gain: fade * (0.85 + random() * 0.15),
      click: book.click * tone * (0.88 + random() * 0.24),
      slide: book.slide * tone * (0.85 + random() * 0.3),
      slideLength: between(book.slideLength),
    })
    at += gaps[i] * scale
  }
  return {
    leaves,
    drag: { band: book.drag.band * tone, level: book.drag.level },
    settle: { at: run, length: between(book.settle.length), band: book.settle.band * tone, gain: book.settle.gain },
  }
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
