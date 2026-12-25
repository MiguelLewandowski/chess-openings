import type { ExerciseMove, GameStatus } from '@/store/GameStore'
import type { LessonStep } from './lesson-steps'
import type { SparringOutcome } from './sparring'

// When the page-turn and the mate sounds play. Pure, so the rules are tested without a browser;
// the synthesis lives in sound-scores.ts.

// --- Turning a book's pages -------------------------------------------------------------------

export type PageTurnTrigger = 'tap' | 'hover' | 'focus'

export interface PageTurnRequest {
  trigger: PageTurnTrigger
  now: number
  // The row is moving by itself (the landing's cruise, a glide under a still pointer).
  automatic: boolean
  // The visitor has already clicked, tapped or typed on the page.
  interacted: boolean
  // What the speaker button saved: null when the visitor never chose (then it is on).
  savedSetting: 'on' | 'off' | null
}

// A pointer sweeping a row of books must not sound like riffling a deck of cards.
export const PAGE_TURN_GAP_MS = 600

export function createPageTurnGate(gapMs = PAGE_TURN_GAP_MS) {
  let last = -Infinity
  return {
    allow(request: PageTurnRequest): boolean {
      if (request.automatic || request.savedSetting === 'off') return false
      // The browser starts audio only after a click, tap or key; a hover before any is silent.
      if (request.trigger === 'hover' && !request.interacted) return false
      if (request.now - last < gapMs) return false
      last = request.now
      return true
    },
  }
}

// A thumb riffling through a book: the leaves slipping off it one by one, the thumb dragging
// along the edge, the pile settling at the end (how each sounds is in sound-scores.ts; `click` is the
// pitch of the leaf, `slide` and `slideLength` its slide). The thumb speeds up
// (each gap shorter than the one before) and lets go more softly towards the end, and no two
// leaves are alike. Times in seconds from the start, pitches in Hz (the middle of each filter).
// Three books: thick book paper, a pocket edition (thin, quick, light) and a big hardcover
// (fewer, heavier leaves and a deeper settle).
export type RifflePreset = 'thick' | 'pocket' | 'hardcover'

// The one the app plays (the owner's pick of the listening page).
export const APP_RIFFLE: RifflePreset = 'hardcover'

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
    settle: { length: [0.08, 0.1], band: 280, gain: 0.7 },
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

interface PracticeMoment {
  step: LessonStep
  status: GameStatus
  exerciseId: string | null
  exerciseMoves: ExerciseMove[]
  currentNodeId: string | null
  mistakes: number
  combo: number
  coached: boolean
  // A question answered without the arrow.
  found: boolean
}

export interface PracticeSound {
  // What the student's move earned; null when the change is the other side's reply.
  answer: 'correct' | 'wrong' | null
  combo: number
  finish: 'mate' | 'complete' | null
}

// What the board says about the change from `prev` to `next`: a note per right move (higher with
// the combo), a low one for a move off the line, and the end of a practised line. A demonstration
// has nothing to answer: its moves are the ones the arrow shows. Nor does a lesson's memory: the
// page says what each move was worth, and its chord waits for the pawn (see LessonEnd); a question
// answered has its note. A mate sounds
// as a mate everywhere.
export function practiceSound(next: PracticeMoment, prev: PracticeMoment): PracticeSound | null {
  if (next.exerciseId !== prev.exerciseId) return null
  if (next.step !== 'recall') return next.found && !prev.found ? { answer: 'correct', combo: 1, finish: null } : null
  if (next.mistakes > prev.mistakes) return next.coached ? null : { answer: 'wrong', combo: 0, finish: null }
  if (next.currentNodeId === prev.currentNodeId || next.currentNodeId === null) return null
  const node = next.exerciseMoves.find((m) => m.id === next.currentNodeId)
  // One step down the line from where the board was: a move just played, not a restored run
  // jumping to its end.
  if (!node || node.parentId !== prev.currentNodeId) return null
  return {
    answer: node.isOpponentResponse || (next.coached && !next.found) ? null : 'correct',
    combo: Math.max(1, next.combo),
    // The student's own mate gets the stronger reward; any other end, the usual chord.
    finish: next.status !== 'completed' || (next.coached && practiceFinishSound(node) === 'complete') ? null : practiceFinishSound(node),
  }
}

export function sparringEndSound(outcome: SparringOutcome): 'mate' | 'game-end' {
  return outcome.result === 'win' && outcome.reason === 'checkmate' ? 'mate' : 'game-end'
}
