import { describe, expect, it } from 'vitest'
import { addShownPaths, drawPracticePath, nextDeviation, practicePaths, practicePathsOf, seenPaths, storedShownPaths, walkPath, type PathNode } from '../PracticePath'

const MEASURED = { also: [], miss: [] }
let ids = 0
// Each line hangs from the moves it shares with the ones before it, as the import writes them:
// White is the student, and every position is measured unless the move is marked with "?".
function tree(lines: string[], shares: Record<string, number> = {}): PathNode[] {
  const nodes: PathNode[] = []
  for (const line of lines) {
    let parentId: string | null = null
    line.split(' ').forEach((token, ply) => {
      const san = token.replace('?', '')
      let node = nodes.find((n) => n.parentId === parentId && n.san === san)
      if (!node) {
        const isOpponentResponse = ply % 2 === 1
        node = { id: String(++ids).padStart(6, '0'), parentId, san, isOpponentResponse, share: shares[san] ?? null, alternatives: isOpponentResponse || token.endsWith('?') ? null : MEASURED }
        nodes.push(node)
      }
      parentId = node.id
    })
  }
  return nodes
}

const MAIN = 'e4 e5 Bc4 Nf6 d3 Nc6 Nf3'
const LINES = [MAIN, 'e4 e5 Bc4 Bc5 Nf3', 'e4 e5 Bc4 d6 Nf3 Be7 d4', 'e4 e5 Bc4 d6 Nf3 Nf6 d3']
const SHARES = { Nf6: 0.5, Bc5: 0.2, d6: 0.3, Be7: 0.6 }
const sans = (path: { sans: string[] } | null) => path?.sans.join(' ')
const moves = (line: string) => line.split(' ')

describe('practicePaths', () => {
  it('should list the main line first, then each way the opponent can go', () => {
    const paths = practicePaths(tree(LINES, SHARES))
    expect(paths.map(sans)).toEqual(LINES)
    expect(paths.map((p) => p.deviations)).toEqual([[], [4], [4], [4, 6]])
    expect(paths.map((p) => Number(p.weight.toFixed(3)))).toEqual([0.5, 0.2, 0.18, 0.15])
  })

  it("should follow the book at the student's turn and leave out a reply the lesson does not answer", () => {
    expect(practicePaths(tree([MAIN, 'e4 e5 Nf3 Nc6 Bb5', 'e4 c5'])).map(sans)).toEqual([MAIN])
  })

  it('should leave out a deviation with a position nobody measured, but never the main line', () => {
    const lines = ['e4? e5 Bc4? Nf6 d3?', 'e4 e5 Bc4 Bc5 Nf3?', 'e4 e5 Bc4 d6 Nf3']
    expect(practicePaths(tree(lines)).map(sans)).toEqual(['e4 e5 Bc4 Nf6 d3', 'e4 e5 Bc4 d6 Nf3'])
  })

  it('should have nothing for an exercise without moves', () => {
    expect(practicePaths([])).toEqual([])
    expect(drawPracticePath([], [], () => 0)).toBeNull()
  })
})

describe('walkPath', () => {
  it('should stop where the moves leave the lesson', () => {
    const nodes = tree(LINES)
    expect(walkPath(nodes, moves('e4 e5 Bc4 d6 Nf3')).map((n) => n.san)).toEqual(moves('e4 e5 Bc4 d6 Nf3'))
    expect(walkPath(nodes, moves('e4 e5 Bc4 h6 Nf3')).map((n) => n.san)).toEqual(moves('e4 e5 Bc4'))
    expect(walkPath(nodes, moves('d4'))).toEqual([])
  })
})

describe('seenPaths', () => {
  const paths = practicePaths(tree(LINES, SHARES))
  const seen = (practiced: boolean, ...runs: string[]) => seenPaths(paths, { practiced, runs: runs.map(moves) }).map(sans)

  it('should count a practice without a path as the main line', () => {
    expect(seen(false)).toEqual([])
    expect(seen(true)).toEqual([MAIN])
  })

  it('should tell a deviation from the one inside it', () => {
    expect(seen(true, LINES[2])).toEqual([MAIN, LINES[2]])
    expect(seen(true, LINES[3])).toEqual([MAIN, LINES[3]])
  })

  it('should still count a run from before the lesson grew, and forget a deviation it lost', () => {
    expect(seen(true, 'e4 e5 Bc4 Bc5')).toEqual([MAIN, LINES[1]])
    expect(seen(true, 'e4 e5 Bc4 h6 Nf3')).toEqual([MAIN])
  })

  it('should not take a run of the line the lesson had before for the one of today', () => {
    expect(seen(false, 'e4 e5 Bc4 h6 Nf3')).toEqual([])
    expect(seen(false, 'e4 e5 Bc4 h6 Nf3', LINES[1])).toEqual([LINES[1]])
  })
})

describe('drawPracticePath', () => {
  const paths = practicePaths(tree(LINES, SHARES))
  const draw = (seen: number[], at: number) => sans(drawPracticePath(paths, seen.map((i) => paths[i]), () => at))

  it('should start with the main line, whatever the draw', () => {
    expect(draw([], 0)).toBe(MAIN)
    expect(draw([], 0.999)).toBe(MAIN)
  })

  it('should never ask a deviation the student has not seen', () => {
    for (const at of [0, 0.5, 0.999]) expect(draw([0], at)).toBe(MAIN)
  })

  it('should draw by frequency among what was seen', () => {
    // 0.5 for the main line and 0.2 for 2...Bc5: 0.71 parts them.
    expect(draw([0, 1], 0.71)).toBe(MAIN)
    expect(draw([0, 1], 0.72)).toBe(LINES[1])
    expect(draw([0, 1], 0.999)).toBe(LINES[1])
  })

  it('should never let the main line weigh less than a deviation', () => {
    const rare = practicePaths(tree([MAIN, LINES[1]], { Nf6: 0.01, Bc5: 0.8 }))
    expect(sans(drawPracticePath(rare, rare, () => 0.49))).toBe(MAIN)
    expect(sans(drawPracticePath(rare, rare, () => 0.51))).toBe(LINES[1])
  })
})

describe('nextDeviation', () => {
  const paths = practicePaths(tree(LINES, SHARES))
  const next = (...seen: number[]) => sans(nextDeviation(paths, seen.map((i) => paths[i]))?.path ?? null)

  it('should choose the most common reply, not the most common path', () => {
    // 2...d6 is met in 0.33 of the games, split in two paths of 0.18 and 0.15; 2...Bc5, in 0.2.
    expect(next(0)).toBe(LINES[2])
    expect(next(0, 2)).toBe(LINES[1])
    expect(next(0, 1)).toBe(LINES[2])
    expect(next(0, 1, 2)).toBe(LINES[3])
  })

  it('should say which reply is the new one, past the ones already seen on the way', () => {
    const reply = (...seen: number[]) => nextDeviation(paths, seen.map((i) => paths[i]))?.reply
    expect(reply(0)).toBe(4)
    // 2...d6 was seen: what is new is what comes after it, 3...Nf6.
    expect(reply(0, 1, 2)).toBe(6)
  })

  it('should be null when every deviation was seen, or there is none', () => {
    expect(next(0, 1, 2, 3)).toBeUndefined()
    expect(nextDeviation(practicePaths(tree([MAIN])), [])).toBeNull()
  })

  it('should take the main line for seen in a new lesson, which shows it first', () => {
    expect(next()).toBe(LINES[2])
  })
})

describe('practicePathsOf', () => {
  const nodes = tree(LINES, SHARES)
  const of = (practiced: boolean, runs: string[], at: number) => practicePathsOf(nodes, { practiced, runs: runs.map(moves) }, () => at)

  it('should practise what was seen and show what was not', () => {
    expect(of(false, [], 0.99)).toEqual({ seen: 0, total: 4, next: moves(MAIN), fresh: moves(LINES[2]), freshReply: 4 })
    expect(of(true, [], 0.99)).toEqual({ seen: 1, total: 4, next: moves(MAIN), fresh: moves(LINES[2]), freshReply: 4 })
    expect(of(true, [LINES[2]], 0.99)).toEqual({ seen: 2, total: 4, next: moves(LINES[2]), fresh: moves(LINES[1]), freshReply: 4 })
    expect(of(true, LINES, 0)).toEqual({ seen: 4, total: 4, next: moves(MAIN), fresh: null, freshReply: null })
  })
})

describe('addShownPaths', () => {
  const nodes = tree(LINES)
  const add = (stored: unknown, ...shown: string[]) => addShownPaths(nodes, stored, shown.map(moves))

  it('should only add up, once each', () => {
    expect(add(null, LINES[1])).toEqual([LINES[1]])
    expect(add([LINES[1]], LINES[2], LINES[1])).toEqual([LINES[1], LINES[2]])
    expect(add([LINES[1]])).toEqual([LINES[1]])
  })

  it('should keep only the part the lesson has', () => {
    expect(add([], 'e4 e5 Bc4 h6 d4', 'd4 d5')).toEqual(['e4 e5 Bc4'])
  })

  it('should read a damaged column as nothing', () => {
    expect(add({ a: 1 })).toEqual([])
    expect(storedShownPaths([1, '', LINES[1]])).toEqual([LINES[1]])
  })
})
