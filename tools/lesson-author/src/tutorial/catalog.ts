import { FUNDAMENTOS } from './fundamentos'
import type { Tutorial } from './pgn'
import { PRIMEIROS_PASSOS } from './primeiros-passos'

// The tutorials, in the order a beginner takes them, with the file each one is written to.
// Only "Fundamentos" teaches moves an engine can judge: "Primeiros passos" accepts any move
// of the piece ("move the rook anywhere"), so it gets the board checks alone.
export const TUTORIALS: { file: string; content: Tutorial; engineChecked: boolean }[] = [
  { file: 'primeiros-passos.pgn', content: PRIMEIROS_PASSOS, engineChecked: false },
  { file: 'fundamentos.pgn', content: FUNDAMENTOS, engineChecked: true },
]
