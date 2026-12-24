// Where a free game of each opening course begins: the position that defines the course, chosen by
// hand, with the opponent to move, so the first thing the student meets is a choice of the other
// side, as in a real game. Every position is on the line of most lessons of its course.
export interface OpeningStart {
  // The moves from the initial position, as they are written in the lessons.
  line: readonly string[]
  fen: string
  color: 'white' | 'black'
}

const CARO_KANN_EXCHANGE: OpeningStart = {
  line: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3'],
  fen: 'rnbqkbnr/pp2pppp/8/3p4/3P4/3B4/PPP2PPP/RNBQK1NR b KQkq - 1 4',
  color: 'white',
}

export const OPENING_STARTS: ReadonlyMap<string, OpeningStart> = new Map<string, OpeningStart>([
  [
    'abertura-do-bispo-equilibrado',
    { line: ['e4', 'e5', 'Bc4'], fen: 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2', color: 'white' },
  ],
  ['caro-kann-variante-das-trocas-equilibrado', CARO_KANN_EXCHANGE],
  ['caro-kann-exchange-variation-balanced', CARO_KANN_EXCHANGE],
  [
    'defesa-francesa-equilibrado',
    { line: ['e4', 'e6'], fen: 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', color: 'black' },
  ],
  // 2.Bf4 and not 1.d4: it is what makes the game a London, and 11 of the 15 lessons go through it.
  [
    'sistema-londres',
    { line: ['d4', 'd5', 'Bf4'], fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR b KQkq - 1 2', color: 'white' },
  ],
])

export function openingStart(slug: string): OpeningStart | null {
  return OPENING_STARTS.get(slug) ?? null
}
