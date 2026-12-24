import { drawMove, encodePositions, MAIA_INPUT_SHAPE, moveChances } from './maia'

const WORKER_URL = '/maia/worker.mjs'

// How long a turn waits for the network, download included, before the other engine plays instead.
export const MAIA_PATIENCE_MS = 3000

type Answer = { type: 'ready' } | { type: 'policy'; id: number; logits: Float32Array } | { type: 'failed' }

// Not in every browser, nor in TypeScript's own types.
function savesData(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  return connection?.saveData === true
}

// The network in its own worker. It is never needed: whenever it is late or broken `move` answers
// null, and the caller plays with the engine it already has.
export class MaiaPlayer {
  private readonly worker: Worker | null
  private readonly startedAt = Date.now()
  private waiting = new Map<number, (logits: Float32Array | null) => void>()
  private state: 'loading' | 'ready' | 'failed' = 'loading'
  private lastId = 0

  constructor() {
    this.worker = this.start()
  }

  private start(): Worker | null {
    // Some 6 MB the first time: not for who asked the browser to spare their data.
    if (savesData()) {
      this.state = 'failed'
      return null
    }
    try {
      const worker = new Worker(WORKER_URL, { type: 'module' })
      worker.addEventListener('error', () => this.fail())
      worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
        if (data.type === 'failed') this.fail()
        else if (data.type === 'ready') this.state = 'ready'
        else this.settle(data.id, data.logits)
      })
      return worker
    } catch {
      this.state = 'failed'
      return null
    }
  }

  // The move (UCI) for the last position of `history`, or null when there is none in time.
  async move(history: readonly string[], temperature: number, random: () => number): Promise<string | null> {
    if (!this.worker || this.state === 'failed') return null
    // While it downloads the patience counts from the start of the game, not from every turn: a
    // slow connection costs one wait, and the network joins the game when it arrives.
    const patience = this.state === 'ready' ? MAIA_PATIENCE_MS : Math.max(0, this.startedAt + MAIA_PATIENCE_MS - Date.now())
    if (patience === 0) return null
    const id = ++this.lastId
    const planes = encodePositions(history)
    const logits = await new Promise<Float32Array | null>((resolve) => {
      this.waiting.set(id, resolve)
      setTimeout(() => this.settle(id, null), patience)
      this.worker?.postMessage({ id, planes, shape: MAIA_INPUT_SHAPE }, [planes.buffer])
    })
    return logits && drawMove(moveChances(logits, history[history.length - 1], temperature), random)
  }

  terminate(): void {
    this.fail()
    this.worker?.terminate()
  }

  private fail(): void {
    this.state = 'failed'
    for (const id of [...this.waiting.keys()]) this.settle(id, null)
  }

  private settle(id: number, logits: Float32Array | null): void {
    this.waiting.get(id)?.(logits)
    this.waiting.delete(id)
  }
}
