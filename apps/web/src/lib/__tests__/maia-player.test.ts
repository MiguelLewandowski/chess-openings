import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAIA_MOVES } from '../maia'
import { MAIA_PATIENCE_MS, MaiaPlayer } from '../maia-player'

const START = ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1']

class FakeWorker extends EventTarget {
  static last: FakeWorker
  sent: { id: number }[] = []
  terminated = false
  constructor(readonly url: string) {
    super()
    FakeWorker.last = this
  }
  postMessage(message: { id: number }) {
    this.sent.push(message)
  }
  terminate() {
    this.terminated = true
  }
  says(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
  // An answer that only leaves room for e2e4.
  answers(id: number) {
    const logits = new Float32Array(MAIA_MOVES.size).fill(-100)
    logits[MAIA_MOVES.get('e2e4') as number] = 100
    this.says({ type: 'policy', id, logits })
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('Worker', FakeWorker)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ask = (player: MaiaPlayer) => player.move(START, 1, () => 0.5)

describe('MaiaPlayer', () => {
  it('plays the move the network draws', async () => {
    const player = new MaiaPlayer()
    FakeWorker.last.says({ type: 'ready' })
    const move = ask(player)
    FakeWorker.last.answers(FakeWorker.last.sent[0].id)
    expect(await move).toBe('e2e4')
  })

  it('gives the turn away after three seconds, and only waits for the download once', async () => {
    const player = new MaiaPlayer()
    const first = ask(player)
    await vi.advanceTimersByTimeAsync(MAIA_PATIENCE_MS)
    expect(await first).toBeNull()
    // Still downloading: the next turn does not wait.
    expect(await ask(player)).toBeNull()
    // It arrives later and joins the game.
    FakeWorker.last.says({ type: 'ready' })
    const later = ask(player)
    FakeWorker.last.answers(FakeWorker.last.sent[FakeWorker.last.sent.length - 1].id)
    expect(await later).toBe('e2e4')
  })

  it('gives every turn away once it is broken', async () => {
    const player = new MaiaPlayer()
    const turn = ask(player)
    FakeWorker.last.dispatchEvent(new Event('error'))
    expect(await turn).toBeNull()
    expect(await ask(player)).toBeNull()
  })

  it('does not download anything for who asked to save data', async () => {
    vi.stubGlobal('navigator', { connection: { saveData: true } })
    const started = vi.fn()
    vi.stubGlobal('Worker', started)
    expect(await ask(new MaiaPlayer())).toBeNull()
    expect(started).not.toHaveBeenCalled()
  })

  it('works without workers at all, and stops with the game', async () => {
    const player = new MaiaPlayer()
    const turn = ask(player)
    player.terminate()
    expect(await turn).toBeNull()
    expect(FakeWorker.last.terminated).toBe(true)
    vi.stubGlobal('Worker', class { constructor() { throw new Error('blocked') } })
    expect(await ask(new MaiaPlayer())).toBeNull()
  })
})
