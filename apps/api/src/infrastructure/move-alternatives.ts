import type { MoveAlternatives } from '@chess-openings/domain'
import { ChessWrapper } from './chess'

// The alternatives with every move played on the board from `fen`, so what is stored is spelled
// as the board reports it (the student's move is compared by its SAN). Throws on an illegal
// move: it means the alternatives belong to another position.
export function normalizeAlternatives(fen: string, { also, miss }: MoveAlternatives): MoveAlternatives {
  return {
    also: also.map((m) => ({ ...m, san: playLine(fen, [m.san])[0] })),
    miss: miss.map((m) => {
      const [san, ...line] = playLine(fen, [m.san, ...m.line])
      return { ...m, san, line }
    }),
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
