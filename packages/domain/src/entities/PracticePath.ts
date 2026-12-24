import { type LineNode } from './MoveLine'

// The ways a lesson can be practised. The student always answers with the book's move, so what
// changes from one path to the next is what the opponent chooses: the main line, or one of the
// deviations the lesson teaches. A path is kept as the moves themselves, both sides, because the
// ids change whenever the lesson is edited.

export interface PathNode extends Pick<LineNode, 'id' | 'parentId' | 'san'> {
  isOpponentResponse: boolean
  // Only looked at to know whether the position was measured (see MoveAlternatives).
  alternatives?: unknown
  share?: number | null
}

export interface PracticePath {
  sans: string[]
  // Where the opponent leaves the main line: how many moves there are up to each deviation,
  // itself included. Empty for the main line.
  deviations: number[]
  // How often the opponent goes this way, among the ways the lesson shows.
  weight: number
}

// How a lesson's paths stand for one student. `next` is the one drawn for the next practice.
export interface PracticePaths {
  seen: number
  total: number
  next: string[]
  // `next` takes a deviation the student has not practised yet: its answers have to be taught
  // before they are asked.
  isNew: boolean
}

// A reply nobody measured is a rare one.
const UNKNOWN_SHARE = 0.01

// The main line first, then the deviations in the order of the lesson. A deviation is only there
// when the student has something to answer in it, and when every answer of theirs was measured: in
// a position nobody measured, a good move would count as a mistake.
export function practicePaths(moves: readonly PathNode[]): PracticePath[] {
  const children = new Map<string | null, PathNode[]>()
  for (const move of moves) children.set(move.parentId, [...(children.get(move.parentId) ?? []), move])
  for (const siblings of children.values()) siblings.sort((a, b) => a.id.localeCompare(b.id))

  const paths: PracticePath[] = []
  const follow = (parentId: string | null, path: PracticePath, playable: boolean): void => {
    const [book, ...others] = children.get(parentId) ?? []
    if (!book) {
      if (playable && path.sans.length > 0) paths.push(path)
      return
    }
    const next = (move: PathNode): PracticePath => ({ ...path, sans: [...path.sans, move.san] })
    if (!book.isOpponentResponse) {
      const measured = Boolean(book.alternatives)
      return follow(book.id, next(book), path.deviations.length === 0 || (measured && playable))
    }
    const weigh = (move: PathNode) => (others.length > 0 ? path.weight * (move.share ?? UNKNOWN_SHARE) : path.weight)
    follow(book.id, { ...next(book), weight: weigh(book) }, playable)
    for (const move of others) {
      if (!children.has(move.id)) continue
      follow(move.id, { ...next(move), deviations: [...path.deviations, path.sans.length + 1], weight: weigh(move) }, playable)
    }
  }
  follow(null, { sans: [], deviations: [], weight: 1 }, true)
  return paths
}

// The nodes the moves go through, as far as they are in the lesson.
export function walkPath<T extends Pick<LineNode, 'id' | 'parentId' | 'san'>>(moves: readonly T[], sans: readonly string[]): T[] {
  const walked: T[] = []
  for (const san of sans) {
    const parentId = walked[walked.length - 1]?.id ?? null
    const node = moves.find((move) => move.parentId === parentId && move.san === san)
    if (!node) break
    walked.push(node)
  }
  return walked
}

// The paths the student has practised. A run counts for the path whose deviations it went through,
// so it still counts after the lesson gained moves at the end. `practiced` alone is the main line:
// it is what every practice was before paths were recorded.
export function seenPaths(paths: readonly PracticePath[], { practiced, runs }: { practiced: boolean; runs: readonly (readonly string[])[] }): PracticePath[] {
  const seen = new Set<PracticePath>(practiced ? paths.slice(0, 1) : [])
  for (const run of runs) {
    const through = paths.filter((path) => goesThrough(run, path.sans.slice(0, path.deviations[path.deviations.length - 1] ?? 0)))
    const taken = through.sort((a, b) => b.deviations.length - a.deviations.length)[0]
    if (taken) seen.add(taken)
  }
  return paths.filter((path) => seen.has(path))
}

// The path of the next practice. The main line comes first; after it, the paths already seen and at
// most one new deviation (the most common that is a single step from what was seen), drawn by how
// often the opponent goes each way. The main line is what the lesson teaches: it never weighs less
// than the most common deviation.
export function drawPracticePath(paths: readonly PracticePath[], seen: readonly PracticePath[], random: () => number): PracticePath | null {
  const [main, ...deviations] = paths
  if (!main || !seen.includes(main)) return main ?? null

  const isOneStepAway = (path: PracticePath) =>
    path.deviations.slice(0, -1).every((length) => seen.some((other) => goesThrough(other.sans, path.sans.slice(0, length))))
  const fresh = deviations.filter((path) => !seen.includes(path) && isOneStepAway(path)).sort((a, b) => b.weight - a.weight)[0]
  const pool = deviations.filter((path) => seen.includes(path) || path === fresh)
  const mainWeight = Math.max(main.weight, ...pool.map((path) => path.weight))
  let left = random() * pool.reduce((sum, path) => sum + path.weight, mainWeight) - mainWeight
  if (left < 0) return main
  return pool.find((path) => (left -= path.weight) < 0) ?? main
}

export function practicePathsOf(
  moves: readonly PathNode[],
  history: { practiced: boolean; runs: readonly (readonly string[])[] },
  random: () => number,
): PracticePaths {
  const paths = practicePaths(moves)
  const seen = seenPaths(paths, history)
  const next = drawPracticePath(paths, seen, random)
  return { seen: seen.length, total: paths.length, next: next?.sans ?? [], isNew: next !== null && next.deviations.length > 0 && !seen.includes(next) }
}

const goesThrough = (sans: readonly string[], start: readonly string[]): boolean => start.every((san, ply) => sans[ply] === san)
