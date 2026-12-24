import type { MoveAlternatives, PopularMistake } from '@chess-openings/domain'
import { ChessWrapper } from './chess'

// The alternatives with every move played on the board from `fen`, so what is stored is spelled
// as the board reports it (the student's move is compared by its SAN). Throws on an illegal
// move: it means the alternatives belong to another position.
export function normalizeAlternatives(fen: string, { also, miss, slip }: MoveAlternatives): MoveAlternatives {
  const respell = (m: PopularMistake): PopularMistake => {
    const [san, ...line] = playLine(fen, [m.san, ...m.line])
    return { ...m, san, line }
  }
  return {
    also: also.map((m) => ({ ...m, san: playLine(fen, [m.san])[0] })),
    miss: miss.map(respell),
    ...(slip ? { slip: slip.map(respell) } : {}),
  }
}

function playLine(fen: string, sans: string[]): string[] {
  let current = fen
  return sans.map((san) => {
    const played = ChessWrapper.playMove(current, san)
    if (!played) throw new Error(`Lance alternativo ilegal: ${san} em ${current}`)
    current = played.newFen
    return played.moveDetails.san
  })
}
