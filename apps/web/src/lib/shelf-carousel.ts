// The landing shelf as an endless row: copies of the books on each side of the real ones, a row
// that cruises slowly on its own and stops whenever someone reaches for it. The component reads
// the DOM and moves the row; the decisions live here, measured in pixels of the row.

export interface ShelfGeometry {
  // Width of the visible strip.
  viewport: number
  // Width of one book.
  book: number
  // From the start of one book to the start of the next (book + gap).
  step: number
}

// Copies of the whole set on each side: enough to fill half of the screen beyond the real set.
// No more is needed because the row wraps on every frame it moves (cruise, glide or drag), so
// the middle of the screen never leaves the real set.
export function clonesPerSide(viewport: number, lap: number): number {
  if (lap <= 0) return 0
  return Math.ceil(viewport / 2 / lap)
}

// How far to move the row so the middle of the screen (`center`, in row pixels) is back over the
// real set. Always whole laps: the copy that takes its place is identical, so nothing jumps.
export function wrapShift(center: number, lap: { start: number; length: number }): number {
  const laps = Math.floor((center - lap.start) / lap.length)
  return laps === 0 ? 0 : -laps * lap.length
}

// Row offset that puts book `index` (counted over every copy) in the middle of the screen.
export function centeredOffset(index: number, g: ShelfGeometry): number {
  return index * g.step + g.book / 2 - g.viewport / 2
}

export function nearestBook(offset: number, g: ShelfGeometry): number {
  return Math.round((offset + g.viewport / 2 - g.book / 2) / g.step)
}

// Pixels per second when cruising: slow enough to read the covers, slower on a phone.
export function cruiseSpeed(viewport: number): number {
  return viewport < 640 ? 16 : 22
}

// The speed follows its target over about a third of a second, so the row eases to a stop when
// the pointer arrives and eases off again when it leaves.
const EASE_MS = 350

export function approachSpeed(current: number, target: number, dtMs: number): number {
  return current + (target - current) * Math.min(1, dtMs / EASE_MS)
}

export interface CruiseState {
  reducedMotion: boolean
  // The visitor pressed "Pausar a estante".
  paused: boolean
  // The tab is in the background.
  hidden: boolean
  // The shelf is scrolled out of the page's view.
  offscreen: boolean
  hovering: boolean
  focused: boolean
  touching: boolean
  dragging: boolean
  // An arrow or a release is gliding to a book.
  animating: boolean
  // A book is open on its title page (a first tap on a phone).
  bookOpen: boolean
  // A short rest after the visitor let go, before it moves again.
  resting: boolean
}

export function shouldCruise(s: CruiseState): boolean {
  if (s.reducedMotion) return false
  return !(
    s.paused ||
    s.hidden ||
    s.offscreen ||
    s.hovering ||
    s.focused ||
    s.touching ||
    s.dragging ||
    s.animating ||
    s.bookOpen ||
    s.resting
  )
}
