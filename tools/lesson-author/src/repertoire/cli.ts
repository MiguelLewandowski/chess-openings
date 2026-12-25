import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { BAND_DEPTH, COUNTED_MIN_GAMES, RATING_BANDS, auditedText, isRatingBand, offeredMoves, parsePositionTable, refuseUnanswered, type PositionAnswer, type PositionTable, type RatingBand } from '@chess-openings/domain'
import { readCourse } from '../course'
import { createEngine, createExplorer, resolveUserPath } from '../setup'
import { averageCost, evaluatePosition, worthEvaluating } from './evaluate'
import { addWalk, countPositions, courseAnswers, type CountedPosition } from './walk'

const HELP = `
Conta o que se joga em cada posição, por faixa de rating, e quanto cada lance custa. É a tabela que o
"Meu repertório" usa; nada no site pergunta à Lichess na hora.

Uso:
  pnpm repertoire:count [<curso.pgn>...] --saida <tabela.json> [opções]

Cada PGN é um curso pronto (pnpm lessons:export): entram as posições em que o aluno dele chega. Quem
não segue curso nenhum entra sempre.

Opções:
  --faixa <nome>           só uma faixa (${RATING_BANDS.join(', ')}); pode repetir
  --sem-motor              só as partidas, sem custo nem respostas (o que foi lido fica no cache)
  --depth <n>              profundidade do Stockfish (padrão: 18)
  --stockfish <caminho>    executável do Stockfish (ou STOCKFISH_PATH)

Precisa de LICHESS_TOKEN. Uma requisição por vez; o que já foi lido vem do cache.
Para gravar no banco: pnpm repertoire:import <tabela.json>
`

// The explorer's rating groups are named by where they start, and look at the average of the two
// players of the game.
const BAND_GROUPS: Readonly<Record<RatingBand, number[]>> = {
  UP_TO_1000: [0],
  FROM_1000: [1000, 1200],
  FROM_1400: [1400, 1600],
  FROM_1800: [1800, 2000, 2200, 2500],
}

type Counted = CountedPosition & { key: string; band: RatingBand; studentToMove: boolean }

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      saida: { type: 'string' },
      faixa: { type: 'string', multiple: true, default: [...RATING_BANDS] },
      'sem-motor': { type: 'boolean', default: false },
      depth: { type: 'string', default: '18' },
      stockfish: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || !values.saida) {
    console.log(HELP)
    return values.help ? 0 : 1
  }
  const bands = values.faixa.map((name) => {
    if (!isRatingBand(name)) throw new Error(`faixa desconhecida: ${name}`)
    return name
  })
  const courses = await Promise.all(positionals.map(async (file) => readCourse(auditedText([await readFile(resolveUserPath(file), 'utf8')]))))
  const books: Book[] = [
    { name: 'sem curso, de brancas', color: 'w' as const, book: new Map<string, string>() },
    { name: 'sem curso, de pretas', color: 'b' as const, book: new Map<string, string>() },
    ...courses.map((course) => ({ name: course.name, color: course.student, book: courseAnswers(course) })),
  ]

  const answers = new Map<string, PositionAnswer[]>()
  const lossesAt = (key: string) => new Map((answers.get(key) ?? []).map((a) => [a.san, a.loss]))
  let walked = await walkAll(bands, books, () => [])
  if (!values['sem-motor']) {
    // What to offer is known only after evaluating, and who takes it gets to positions nobody read
    // yet: walk again until there is nothing new.
    const evaluated = new Map<string, Set<string>>()
    while (await evaluateNew(walked.positions, evaluated, answers, values)) walked = await walkAll(bands, books, (key, position) => offeredMoves(position, lossesAt(key)))
  }

  // Everything known about a position is kept, the empty ones included: they say "too few games".
  const { positions, asked } = walked
  const table: PositionTable = {
    readAt: new Date().toISOString(),
    positions: positions.map(({ key, band, games, moves }) => ({ key, band, games, moves, cost: averageCost({ games, moves }, lossesAt(key)) })),
    answers: [...answers.values()].flat(),
  }
  // Whatever the import would refuse is refused here, next to who can fix it.
  await writeFile(resolveUserPath(values.saida), `${JSON.stringify(parsePositionTable(JSON.parse(JSON.stringify(table))))}\n`)

  console.log(`${positions.length} posições, ${table.answers.length} lances avaliados.\nTabela: ${resolveUserPath(values.saida)}`)
  if (values['sem-motor']) return 0
  const without = table.positions.filter((p) => asked.has(`${p.band}|${p.key}`) && (p.cost === null || !answers.get(p.key)?.length))
  console.log(`${without.length} de ${asked.size} posições do aluno sem lance avaliado ou sem perda média.${without.map((p) => `\n  ${p.band} ${p.key}`).join('')}`)
  refuseUnanswered(table)
  return without.length ? 1 : 0
}

interface Book {
  name: string
  color: 'w' | 'b'
  book: ReadonlyMap<string, string>
}

// Every walk of every band, and where each one asks its student, by whose turn it is: what the
// finished table is checked against.
async function walkAll(bands: readonly RatingBand[], books: readonly Book[], offered: (key: string, position: CountedPosition) => readonly string[]): Promise<{ positions: Counted[]; asked: Set<string> }> {
  const counted = new Map<string, Counted>()
  const asked = new Set<string>()
  for (const band of bands) {
    const explorer = createExplorer(console.error, BAND_GROUPS[band])
    if (!explorer.available) throw new Error('falta o LICHESS_TOKEN')
    const count = async (fen: string) => {
      const answer = await explorer.query(fen, 'amateurs')
      if (!answer) throw new Error('o explorer da Lichess não respondeu; o que já foi lido está no cache, rode de novo mais tarde')
      return answer
    }
    for (const { name, color, book } of books) {
      const found = await countPositions({ color, depth: BAND_DEPTH[band], book, count, offered })
      for (const [key, position] of found) {
        addWalk(counted, `${band}|${key}`, { ...position, key, band })
        if (position.games >= COUNTED_MIN_GAMES && position.fen.split(' ')[1] === color) asked.add(`${band}|${key}`)
      }
      console.error(`${band}, ${name}: ${found.size} posições (${counted.size} ao todo)`)
    }
  }
  return { positions: [...counted.values()], asked }
}

// Whether there was anything to evaluate. One run per position, for the moves of every band.
async function evaluateNew(positions: readonly Counted[], evaluated: Map<string, Set<string>>, answers: Map<string, PositionAnswer[]>, options: { depth: string; stockfish?: string }): Promise<boolean> {
  const wanted = new Map<string, { fen: string; played: Set<string> }>()
  for (const { key, fen, games, moves, studentToMove } of positions) {
    if (!studentToMove || games < COUNTED_MIN_GAMES) continue
    const { played } = wanted.get(key) ?? { played: evaluated.get(key) ?? [] }
    wanted.set(key, { fen, played: new Set([...played, ...worthEvaluating({ games, moves })]) })
  }
  const fresh = [...wanted].filter(([key, { played }]) => played.size > (evaluated.get(key)?.size ?? -1))
  if (fresh.length === 0) return false
  const depth = Number(options.depth)
  const best = createEngine({ stockfish: options.stockfish, depth, cloudFirst: true, log: console.error })
  const engine = createEngine({ stockfish: options.stockfish, depth, log: () => {} })
  try {
    for (const [i, [key, { fen, played }]] of fresh.entries()) {
      answers.set(key, await evaluatePosition(fen, [...played], { best, engine }))
      evaluated.set(key, played)
      if ((i + 1) % 25 === 0) console.error(`posições avaliadas: ${i + 1} de ${fresh.length}`)
    }
  } finally {
    await Promise.all([best.close(), engine.close()])
  }
  return true
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? `Erro: ${error.message}` : error)
    process.exit(1)
  })
