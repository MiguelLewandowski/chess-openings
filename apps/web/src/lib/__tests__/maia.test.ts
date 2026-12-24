import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as ort from 'onnxruntime-web/wasm'
import { beforeAll, describe, expect, it } from 'vitest'
import { drawMove, encodePositions, MAIA_INPUT_SHAPE, MAIA_MOVES, moveChances } from '../maia'
import reference from './fixtures/maia-positions.json'

// The very file the browser downloads, against answers computed outside this code (Python).
let net: ort.InferenceSession

beforeAll(async () => {
  ort.env.wasm.numThreads = 1
  net = await ort.InferenceSession.create(readFileSync(fileURLToPath(new URL('../../../public/maia/maia-1100.onnx', import.meta.url))))
})

async function chances(history: string[], temperature = 1): Promise<Record<string, number>> {
  const input = new ort.Tensor('float32', encodePositions(history), [...MAIA_INPUT_SHAPE])
  const { '/output/policy': policy } = await net.run({ '/input/planes': input }, ['/output/policy'])
  const all = moveChances(policy.data as Float32Array, history[history.length - 1], temperature)
  return Object.fromEntries(all.map(({ move, chance }) => [move, chance]))
}

describe('the network, through our reading of the board', () => {
  it('knows 1858 moves', () => {
    expect(MAIA_MOVES.size).toBe(1858)
  })

  it.each(reference)('gives the reference chances: $name', async ({ history, chances: expected }) => {
    const found = await chances(history)
    for (const [move, chance] of Object.entries(expected)) expect(found[move]).toBeCloseTo(chance as number, 3)
    expect(Object.values(found).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
  })

  it('promotes to a queen, on both sides of the board', async () => {
    expect((await chances(['8/P5k1/8/8/8/8/6K1/8 w - - 0 60'])).a7a8q).toBeGreaterThan(0.8)
    expect((await chances(['8/6k1/8/8/8/8/p5K1/8 b - - 0 60'])).a2a1q).toBeGreaterThan(0.8)
  })

  it('keeps closer to the favourite move with a lower temperature', async () => {
    const start = ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1']
    expect((await chances(start, 0.5)).e2e4).toBeGreaterThan((await chances(start, 1)).e2e4)
  })
})

describe('drawMove', () => {
  const two = [
    { move: 'e2e4', chance: 0.7 },
    { move: 'd2d4', chance: 0.3 },
  ]

  it('draws by the chance of each move', () => {
    expect(drawMove(two, () => 0.69)).toBe('e2e4')
    expect(drawMove(two, () => 0.71)).toBe('d2d4')
  })

  it('survives rounding, and has no move when the game is over', () => {
    expect(drawMove([{ move: 'e2e4', chance: 0.999 }], () => 0.9999)).toBe('e2e4')
    expect(drawMove([], () => 0)).toBeNull()
  })
})
