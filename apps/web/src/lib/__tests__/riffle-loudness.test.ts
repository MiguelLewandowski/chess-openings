import { describe, expect, it } from 'vitest'
import { connectOutput } from '@/lib/sound'
import { APP_PAPER, PAPERS, pageTurnScore, type Paper } from '@/lib/sound-scores'
import { APP_RIFFLE, riffleVariation } from '@/lib/sound-cues'

// The riffle rendered for real (an OfflineAudioContext, the same graph the browser builds, with
// the app's output chain) and its loudest sample measured. On a laptop at normal volume, the
// riffle that went live peaked loud enough to sound like a shot; this keeps every paper at
// −18 dBFS or below.
const LIMIT = 10 ** (-18 / 20)

// node-web-audio-api loads the system's audio library (PipeWire on Linux) on import, which a CI
// runner does not have. Then the render cannot run there and these tests say so and skip; the
// graph tests at the end (no native audio) still hold the shape of the sound everywhere.
type Offline = new (channels: number, length: number, rate: number) => { startRendering(): Promise<AudioBuffer> }
let OfflineAudioContext: Offline | null = null
let nativeError = ''
try {
  OfflineAudioContext = ((await import('node-web-audio-api')) as unknown as { OfflineAudioContext: Offline }).OfflineAudioContext
} catch (error) {
  nativeError = error instanceof Error ? error.message.split('\n')[0] : String(error)
}
if (!OfflineAudioContext) console.warn(`Render do folhear pulado: node-web-audio-api não carregou (${nativeError})`)
const RATE = 48000

type Ctx = Parameters<typeof connectOutput>[0]

async function peakOf(build: (ctx: Ctx, out: AudioNode) => void, seconds = 1.2): Promise<number> {
  const ctx = new OfflineAudioContext!(1, Math.ceil(RATE * seconds), RATE) as unknown as Ctx
  build(ctx, connectOutput(ctx, ctx.destination))
  const rendered = await (ctx as unknown as InstanceType<Offline>).startRendering()
  return rendered.getChannelData(0).reduce((max, x) => Math.max(max, Math.abs(x)), 0)
}

const dB = (x: number) => 20 * Math.log10(x)

describe.skipIf(!OfflineAudioContext)('how loud the riffle is (rendered)', () => {
  it('the meter catches a loud sound (a plain tone at half scale goes over the limit)', async () => {
    const peak = await peakOf((ctx, out) => {
      const osc = ctx.createOscillator()
      osc.frequency.value = 440
      const gain = ctx.createGain()
      gain.gain.value = 0.5
      osc.connect(gain).connect(out)
      osc.start(0)
      osc.stop(0.5)
    })
    expect(peak).toBeGreaterThan(LIMIT)
  })

  it.each(Object.keys(PAPERS) as Paper[])('peaks at −18 dBFS or below, whatever the riffle: %s', async (paper) => {
    const peaks: number[] = []
    for (const seed of [0.05, 0.35, 0.65, 0.95]) {
      const riffle = riffleVariation(APP_RIFFLE, () => seed)
      peaks.push(await peakOf((ctx, out) => pageTurnScore(riffle, paper)(ctx, out, 0.01)))
    }
    const loudest = Math.max(...peaks)
    console.log(`${paper}: pico ${dB(loudest).toFixed(1)} dBFS (${peaks.map((p) => dB(p).toFixed(1)).join(', ')})`)
    expect(loudest).toBeGreaterThan(0)
    expect(loudest).toBeLessThanOrEqual(LIMIT)
  })

})

// --- The shape of the sound, read from the graph it builds (no native audio: runs in CI) -------

const FAKE_RATE = 44100

interface Call { kind: string; time: number; value: number }
interface FakeNode { type: string; frequency: Param; gain: Param; Q: Param; next: FakeNode[]; connect(to: FakeNode): FakeNode }
interface Param { value: number; calls: Call[] }

// A stand-in AudioContext that builds nothing but records every node, connection and
// automation call, so a test can read the score as a graph.
function recordingContext() {
  const nodes: { make: string; node: FakeNode }[] = []
  const param = (value = 0): Param & Record<string, unknown> => {
    const p: Param & Record<string, unknown> = { value, calls: [] }
    for (const kind of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime']) {
      p[kind] = (v: number, t: number) => (p.calls.push({ kind, time: t, value: v }), p)
    }
    p.setValueCurveAtTime = (curve: Float32Array, t: number) => (p.calls.push({ kind: 'curve', time: t, value: Math.max(...curve) }), p)
    return p
  }
  const make = (kind: string) => () => {
    const node: FakeNode & Record<string, unknown> = {
      type: '',
      frequency: param(),
      gain: param(1),
      Q: param(),
      next: [],
      connect(to: FakeNode) {
        node.next.push(to)
        return to
      },
      start: () => undefined,
      stop: () => undefined,
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    }
    nodes.push({ make: kind, node })
    return node
  }
  // Another rate than the render's, so the noise buffer cached here is never reused there.
  const ctx = {
    sampleRate: FAKE_RATE,
    currentTime: 0,
    destination: make('destination')(),
    createBufferSource: make('source'),
    createBiquadFilter: make('filter'),
    createGain: make('gain'),
    createDynamicsCompressor: make('compressor'),
    createOscillator: make('oscillator'),
    createBuffer: (_c: number, length: number) => ({ sampleRate: FAKE_RATE, getChannelData: () => new Float32Array(length) }),
  }
  return { ctx: ctx as unknown as Ctx, nodes }
}

function graphOf(paper: Paper) {
  const riffle = riffleVariation(APP_RIFFLE, () => 0.5)
  const { ctx, nodes } = recordingContext()
  pageTurnScore(riffle, paper)(ctx, (nodes.find((n) => n.make === 'destination')?.node ?? {}) as unknown as AudioNode, 0)
  return { riffle, nodes }
}

// How long each sound in the graph takes to rise from silence to its peak.
function fadeIns(nodes: { make: string; node: FakeNode }[]): number[] {
  return nodes
    .filter((n) => n.make === 'gain')
    .map(({ node }) => node.gain.calls)
    .filter((calls) => calls.some((c) => c.kind === 'linearRampToValueAtTime' && c.value > 0))
    .map((calls) => {
      const start = calls.find((c) => c.kind === 'setValueAtTime' && c.value === 0)
      const rise = calls.find((c) => c.kind === 'linearRampToValueAtTime' && c.value > 0)
      return (rise?.time ?? 0) - (start?.time ?? 0)
    })
}

describe.each(Object.keys(PAPERS) as Paper[])('the riffle, read from its graph: %s', (paper) => {
  const { riffle, nodes } = graphOf(paper)

  it('has no low body: no oscillator, and every noise goes first through a high-pass at 150 Hz or more', () => {
    expect(nodes.filter((n) => n.make === 'oscillator')).toHaveLength(0)
    const sources = nodes.filter((n) => n.make === 'source')
    expect(sources.length).toBeGreaterThan(riffle.leaves.length)
    for (const { node } of sources) {
      const first = node.next[0]
      expect(first.type).toBe('highpass')
      expect(first.frequency.value).toBeGreaterThanOrEqual(150)
    }
  })

  it('fades every leaf in over 10 ms or more: no click', () => {
    const fades = fadeIns(nodes)
    expect(fades.length).toBeGreaterThan(riffle.leaves.length)
    for (const fade of fades) expect(fade).toBeGreaterThanOrEqual(0.01 - 1e-9)
  })

  it('ends in a limiter', () => {
    expect(nodes.some((n) => n.make === 'compressor')).toBe(true)
  })
})

describe('the app riffle', () => {
  it('plays one of the soft papers', () => {
    expect(Object.keys(PAPERS)).toContain(APP_PAPER)
  })

  it('the graph reading catches a click: a paper with a 1 ms fade-in shows it', () => {
    const real = PAPERS.papel.attack
    PAPERS.papel.attack = 0.001
    try {
      expect(Math.min(...fadeIns(graphOf('papel').nodes))).toBeLessThan(0.01)
    } finally {
      PAPERS.papel.attack = real
    }
  })
})
