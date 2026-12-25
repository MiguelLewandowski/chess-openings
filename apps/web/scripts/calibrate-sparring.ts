// Measures the sparring levels by playing them against each other and against Stockfish's own
// UCI_Elo (whose floor, 1320, is the anchor), with the same engine and network the browser runs.
//
//   pnpm exec tsx scripts/calibrate-sparring.ts <a> <b> [games] [seed]
//
// <a> and <b> are a level key (l400…l1600), "sf<elo>" (Stockfish with UCI_LimitStrength, e.g.
// sf1320), "random" (any legal move) or "-<level>" (the level without the network: what plays when
// it does not load). Prints the score of <a> and the rating gap it implies.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import * as ort from 'onnxruntime-web/wasm'
import { drawMove, encodePositions, MAIA_INPUT_SHAPE, moveChances } from '../src/lib/maia'
import { botLevel, chooseBotMove, collectCandidates, isBotLevelKey, networkTemperature, seededRandom, slipRateAt } from '../src/lib/sparring-bot'

const require = createRequire(import.meta.url)
type NodeEngine = { listener?: (line: string) => void; sendCommand: (cmd: string) => void }
const initEngine = require('stockfish') as (flavor: string) => Promise<NodeEngine>

// The anchor's think time. UCI_Elo was calibrated at a longer time control, so at this one the
// anchor is somewhat weaker than its number: the gaps measured here lean optimistic.
const ANCHOR_MOVETIME_MS = 300
const MAX_PLIES = 240

class Engine {
  private lines: string[] = []
  private done: ((lines: string[]) => void) | null = null
  private constructor(private readonly engine: NodeEngine) {
    engine.listener = (line) => {
      this.lines.push(line)
      if (line.startsWith('bestmove') && this.done) {
        const resolve = this.done
        this.done = null
        resolve(this.lines)
      }
    }
  }

  static async create(): Promise<Engine> {
    return new Engine(await initEngine('lite-single'))
  }

  search(commands: string[]): Promise<string[]> {
    this.lines = []
    return new Promise((resolve) => {
      this.done = resolve
      commands.forEach((c) => this.engine.sendCommand(c))
    })
  }
}

// `history`: the positions of the game so far, the current one last.
type Player = (history: string[], legal: string[]) => Promise<string>

// The wasm build loads once per process, so both sides share one engine and set their own
// options before every search.
async function makePlayer(spec: string, engine: Engine, network: ort.InferenceSession, random: () => number): Promise<Player> {
  if (spec === 'random') return async (_history, legal) => legal[Math.floor(random() * legal.length)]
  const anchor = /^sf(\d+)$/.exec(spec)
  if (anchor) {
    return async (history) => {
      const fen = history[history.length - 1]
      const lines = await engine.search([
        'setoption name MultiPV value 1',
        'setoption name UCI_LimitStrength value true',
        `setoption name UCI_Elo value ${anchor[1]}`,
        `position fen ${fen}`,
        `go movetime ${ANCHOR_MOVETIME_MS}`,
      ])
      return lines[lines.length - 1].split(' ')[1]
    }
  }
  const alone = spec.startsWith('-')
  const key = alone ? spec.slice(1) : spec
  if (!isBotLevelKey(key)) throw new Error(`Unknown player ${spec}`)
  const level = botLevel(key)
  return async (history, legal) => {
    const fen = history[history.length - 1]
    const temperature = alone ? null : networkTemperature(fen, level, true)
    if (temperature !== null) {
      const input = new ort.Tensor('float32', encodePositions(history), [...MAIA_INPUT_SHAPE])
      const { '/output/policy': policy } = await network.run({ '/input/planes': input }, ['/output/policy'])
      return drawMove(moveChances(policy.data as Float32Array, fen, temperature), random) ?? legal[0]
    }
    const lines = await engine.search([
      'setoption name UCI_LimitStrength value false',
      `setoption name MultiPV value ${level.multiPv}`,
      `position fen ${fen}`,
      `go depth ${level.depth}`,
    ])
    return chooseBotMove({ candidates: collectCandidates(lines), legalMoves: legal, level: { ...level, slipRate: slipRateAt(fen, level) }, random }) ?? legal[0]
  }
}

async function playGame(white: Player, black: Player): Promise<number> {
  const game = new Chess()
  const history = [game.fen()]
  for (let ply = 0; ply < MAX_PLIES && !game.isGameOver(); ply++) {
    const legal = game.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''))
    const move = await (game.turn() === 'w' ? white : black)(history, legal)
    game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    history.push(game.fen())
  }
  if (game.isCheckmate()) return game.turn() === 'w' ? 0 : 1
  return 0.5
}

async function main() {
  const [a, b, gamesArg = '40', seedArg = '1'] = process.argv.slice(2)
  const random = seededRandom(Number(seedArg))
  const engine = await Engine.create()
  ort.env.wasm.numThreads = 1
  const network = await ort.InferenceSession.create(readFileSync(fileURLToPath(new URL('../public/maia/maia-1100.onnx', import.meta.url))))
  const pa = await makePlayer(a, engine, network, random)
  const pb = await makePlayer(b, engine, network, random)
  const games = Number(gamesArg)
  let score = 0
  let wins = 0
  let draws = 0
  for (let i = 0; i < games; i++) {
    const aWhite = i % 2 === 0
    const white = await playGame(aWhite ? pa : pb, aWhite ? pb : pa)
    const result = aWhite ? white : 1 - white
    score += result
    if (result === 1) wins++
    if (result === 0.5) draws++
  }
  const share = score / games
  const clipped = Math.min(Math.max(share, 0.5 / games), 1 - 0.5 / games)
  const gap = Math.round(400 * Math.log10(clipped / (1 - clipped)))
  console.log(JSON.stringify({ a, b, games, wins, draws, losses: games - wins - draws, score: share, gap }))
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
