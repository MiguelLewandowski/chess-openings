import type { BoardMatch } from '@chess-openings/domain'

// Compares boards square by square: transpositions and neighbouring positions match for free.

// 64 characters, a8 to h1, "." for empty.
export const squaresOf = (fen: string): string => fen.split(' ')[0].replace(/\//g, '').replace(/\d/g, (digits) => '.'.repeat(Number(digits)))

export interface Likeness {
  score: number
  match: BoardMatch
}

const FAR: Likeness = { score: 0, match: null }

// One move changes 2 squares, castling 4. With the same pawns, up to 10 is still the same structure.
export function likeness(a: string, b: string): Likeness {
  const [x, y] = [squaresOf(a), squaresOf(b)]
  if (x.length !== 64 || y.length !== 64) return FAR
  let changed = 0
  let pawns = 0
  for (let i = 0; i < 64; i++) {
    if (x[i] === y[i]) continue
    changed++
    if (/p/i.test(x[i] + y[i])) pawns++
  }
  if (changed === 0) return { score: a.split(' ')[1] === b.split(' ')[1] ? 1 : 0.9, match: 'same' }
  if (changed <= 2) return { score: 0.7, match: 'near' }
  if (changed <= 4) return { score: 0.5, match: 'near' }
  return pawns === 0 && changed <= 10 ? { score: 0.4, match: 'structure' } : FAR
}

// What a teacher would call the pawns on the board: words added to the question.
export function structureNames(fen: string): string[] {
  const squares = squaresOf(fen)
  const names = new Set<string>()
  for (const [pawn, forward] of [['P', 1], ['p', -1]] as const) {
    const own: number[][] = Array.from({ length: 8 }, () => [])
    const theirs: number[][] = Array.from({ length: 8 }, () => [])
    for (let i = 0; i < 64; i++) {
      const rank = 8 - Math.floor(i / 8)
      if (squares[i] === pawn) own[i % 8].push(rank)
      else if (/p/i.test(squares[i])) theirs[i % 8].push(rank)
    }
    const has = (file: number) => (own[file]?.length ?? 0) > 0
    const [c, d, e] = [2, 3, 4]
    if (has(d) && !has(c) && !has(e)) names.add('peão isolado')
    if (has(c) && has(d) && !has(c - 1) && !has(e) && theirs[c].length === 0 && theirs[d].length === 0) names.add('peões colgantes')
    const passed = own.some((ranks, file) =>
      ranks.some((rank) => (forward === 1 ? rank >= 5 : rank <= 4) && [file - 1, file, file + 1].every((next) => !(theirs[next] ?? []).some((other) => (other - rank) * forward > 0))),
    )
    if (passed) names.add('peão passado')
  }
  return [...names]
}
