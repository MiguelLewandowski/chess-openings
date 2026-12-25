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

// How a lesson's paths stand for one student.
export interface PracticePaths {
  // Practised from memory or shown with arrows, the main line included.
  seen: number
  total: number
  // The one drawn for the next practice from memory: always one the student has seen, or the main
  // line of a new lesson.
  next: string[]
  // The one to show next, with arrows (see nextDeviation); null when none is left.
  fresh: string[] | null
  // How many of its moves there are up to the reply the student has never met, itself included: on the
  // way there it may take another one they know.
  freshReply: number | null
}

// What the student has done in the lesson: practised its line as it is today, and each way they went
// through it, played from memory or shown.
export interface PathHistory {
  practiced: boolean
  runs: readonly (readonly string[])[]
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

// The paths the student has seen. A run counts for the path whose deviations it went through,
// so it still counts after the lesson gained moves at the end. The main line has none to tell it by:
// `practiced` alone says it was seen, and a run of the line the lesson had before does not.
export function seenPaths(paths: readonly PracticePath[], { practiced, runs }: PathHistory): PracticePath[] {
  const main = paths[0]
  const seen = new Set<PracticePath>(practiced && main ? [main] : [])
  for (const run of runs) {
    const through = paths.filter((path) => goesThrough(run, path.sans.slice(0, path.deviations[path.deviations.length - 1] ?? 0)))
    const taken = through.sort((a, b) => b.deviations.length - a.deviations.length)[0]
    if (taken && taken !== main) seen.add(taken)
  }
  return paths.filter((path) => seen.has(path))
}

// The path of the next practice, drawn among the ones already seen by how often the opponent goes
// each way: what was never taught is not asked. The main line is what the lesson teaches: it comes
// first, and never weighs less than the most common deviation.
export function drawPracticePath(paths: readonly PracticePath[], seen: readonly PracticePath[], random: () => number): PracticePath | null {
  const [main, ...deviations] = paths
  if (!main || !seen.includes(main)) return main ?? null

  const pool = deviations.filter((path) => seen.includes(path))
  const mainWeight = Math.max(main.weight, ...pool.map((path) => path.weight))
  let left = random() * pool.reduce((sum, path) => sum + path.weight, mainWeight) - mainWeight
  if (left < 0) return main
  return pool.find((path) => (left -= path.weight) < 0) ?? main
}

// The deviation to show next: it takes the reply the student is most likely to meet among the ones
// never seen, whatever comes after it. So the paths are grouped by the reply where they leave what
// the student knows, and the group that happens most often wins; inside it, the most common path.
// The main line counts as seen: the lesson always shows it first.
export function nextDeviation(paths: readonly PracticePath[], seen: readonly PracticePath[]): { path: PracticePath; reply: number } | null {
  const known = [...paths.slice(0, 1), ...seen]
  const groups = new Map<string, { weight: number; path: PracticePath; reply: number }>()
  for (const path of paths) {
    if (known.includes(path)) continue
    const reply = path.sans.findIndex((_, ply) => !known.some((other) => goesThrough(other.sans, path.sans.slice(0, ply + 1)))) + 1
    if (reply === 0) continue
    const key = path.sans.slice(0, reply).join(' ')
    const group = groups.get(key)
    groups.set(key, {
      weight: (group?.weight ?? 0) + path.weight,
      path: group && group.path.weight >= path.weight ? group.path : path,
      reply,
    })
  }
  return [...groups.values()].sort((a, b) => b.weight - a.weight)[0] ?? null
}

export function practicePathsOf(moves: readonly PathNode[], history: PathHistory, random: () => number): PracticePaths {
  const paths = practicePaths(moves)
  const seen = seenPaths(paths, history)
  const fresh = nextDeviation(paths, seen)
  return {
    seen: seen.length,
    total: paths.length,
    next: drawPracticePath(paths, seen, random)?.sans ?? [],
    fresh: fresh?.path.sans ?? null,
    freshReply: fresh?.reply ?? null,
  }
}

// The deviations shown in a run, kept one string each ("e4 e5 Bc4 d6 Nf3"): the ones already there
// plus these, as far as they are in the lesson. Reporting one twice changes nothing.
export function addShownPaths(moves: readonly Pick<LineNode, 'id' | 'parentId' | 'san'>[], stored: unknown, shown: readonly (readonly string[])[]): string[] {
  const walked = shown.map((sans) => walkPath(moves, sans).map((move) => move.san).join(' '))
  return [...new Set([...storedShownPaths(stored), ...walked.filter((path) => path !== '')])]
}

// What the database (a free JSON column) kept; empty when it is not a list.
export function storedShownPaths(stored: unknown): string[] {
  return Array.isArray(stored) ? stored.filter((path): path is string => typeof path === 'string' && path !== '') : []
}

const goesThrough = (sans: readonly string[], start: readonly string[]): boolean => start.every((san, ply) => sans[ply] === san)
