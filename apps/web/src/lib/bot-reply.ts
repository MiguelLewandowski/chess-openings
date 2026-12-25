import { Chess } from 'chess.js'
import { chooseBotMove, networkTemperature, slipRateAt, type BotLevel, type Candidate } from './sparring-bot'

const PROMOTIONS = ['q', 'r', 'b', 'n']

// A pawn that promotes becomes a queen, like the student's; only when the queen would leave the
// student without a move, and the game in a draw nobody asked for, it becomes the next piece.
export function botPromotion(fen: string, uci: string): string {
  if (uci.length < 5) return uci
  const squares = uci.slice(0, 4)
  const piece = PROMOTIONS.find((promotion) => {
    const game = new Chess(fen)
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion })
    return !game.isStalemate()
  })
  return squares + (piece ?? 'q')
}

// One move per promoting pawn, first come first kept.
function settled<T>(fen: string, items: readonly T[], moveOf: (item: T) => string, withMove: (item: T, move: string) => T): T[] {
  const byMove = new Map<string, T>()
  for (const item of items) {
    const move = botPromotion(fen, moveOf(item))
    if (!byMove.has(move)) byMove.set(move, withMove(item, move))
  }
  return [...byMove.values()]
}

// The bot's move: the network that plays like people where the level uses it; otherwise, or when
// it is late, the engine lists its candidates and the level picks one. Null when nobody answers.
export async function botReply({
  fens,
  level,
  fromLesson,
  random,
  network,
  candidates,
}: {
  // The positions of the game, the live one last.
  fens: readonly string[]
  level: BotLevel
  fromLesson: boolean
  random: () => number
  network: (temperature: number) => Promise<string | null>
  candidates: (search: Pick<BotLevel, 'depth' | 'multiPv'>) => Promise<Candidate[] | null>
}): Promise<string | null> {
  const fen = fens[fens.length - 1]
  const temperature = networkTemperature(fen, level, fromLesson)
  const human = temperature === null ? null : await network(temperature)
  if (human) return botPromotion(fen, human)

  const listed = await candidates({ depth: level.depth, multiPv: level.multiPv })
  if (!listed) return null
  const legal = new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''))
  return chooseBotMove({
    candidates: settled(fen, listed, (c) => c.move, (c, move) => ({ ...c, move })),
    legalMoves: settled(fen, legal, (m) => m, (_, move) => move),
    level: { ...level, slipRate: slipRateAt(fen, level) },
    random,
  })
}
