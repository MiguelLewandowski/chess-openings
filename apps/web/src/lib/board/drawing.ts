import type { Point, Square } from './squares'

// What is drawn over a position: an arrow, or a circle when there is no `to`. The colours are the
// inks of chess-board.css.
export type Ink = 'green' | 'red' | 'blue' | 'yellow'

export interface Drawing<I extends string = Ink> {
  from: Square
  to?: Square
  ink: I
  // Written on the arrow: its place in a plan.
  mark?: string
  // Two arrows along the same squares each keep to their own left.
  aside?: boolean
}

// In squares. The arrow leaves from the edge of its own piece, which it must not cover, and its
// tip touches the centre of the square it points to.
const START = 0.3
const SHAFT = 0.16
const HEAD_LENGTH = 0.46
const HEAD_WIDTH = 0.62

export const CIRCLE = { radius: 0.435 }

// The outline of an arrow, one shape for the shaft and the head: two translucent shapes would show
// a darker patch where they meet.
export function arrowOutline(from: Point, to: Point): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  if (length === 0) return []
  const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
  const neck = length - HEAD_LENGTH
  // `ahead` from the centre of the first square, `aside` to the left or right of the line.
  const at = (ahead: number, aside: number): Point => ({
    x: from.x + along.x * ahead - along.y * aside,
    y: from.y + along.y * ahead + along.x * aside,
  })
  return [at(START, -SHAFT / 2), at(neck, -SHAFT / 2), at(neck, -HEAD_WIDTH / 2), at(length, 0), at(neck, HEAD_WIDTH / 2), at(neck, SHAFT / 2), at(START, SHAFT / 2)]
}

// Both ends moved to the left of the way it goes, for an arrow that shares its line with another.
const ASIDE = 0.2
export function setAside(from: Point, to: Point): [Point, Point] {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
  const shift = { x: ((to.y - from.y) / length) * ASIDE, y: (-(to.x - from.x) / length) * ASIDE }
  return [from, to].map(({ x, y }) => ({ x: x + shift.x, y: y + shift.y })) as [Point, Point]
}

// The middle of the shaft, where the mark goes.
export function arrowMiddle(from: Point, to: Point): Point {
  const [start, neck] = arrowCore(from, to)
  return { x: (start.x + neck.x) / 2, y: (start.y + neck.y) / 2 }
}

// The line along the middle of the shaft.
export function arrowCore(from: Point, to: Point): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const at = (ahead: number): Point => ({ x: from.x + ((to.x - from.x) * ahead) / length, y: from.y + ((to.y - from.y) * ahead) / length })
  return length === 0 ? [] : [at(START), at(length - HEAD_LENGTH)]
}

export const toPoints = (outline: Point[]) => outline.map(({ x, y }) => `${+x.toFixed(3)},${+y.toFixed(3)}`).join(' ')

// The student's own drawing: the same one again takes it away, in another ink it changes.
export function toggleDrawing(drawings: readonly Drawing[], drawn: Drawing): Drawing[] {
  const same = drawings.find(({ from, to }) => from === drawn.from && to === drawn.to)
  const others = drawings.filter((drawing) => drawing !== same)
  return same?.ink === drawn.ink ? others : [...others, drawn]
}
