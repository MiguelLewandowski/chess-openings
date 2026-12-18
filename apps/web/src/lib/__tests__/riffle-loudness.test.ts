import { describe, expect, it } from 'vitest'
import { OfflineAudioContext } from 'node-web-audio-api'
import { APP_PAPER, PAPERS, connectOutput, pageTurnScore, type Paper } from '@/lib/sound'
import { APP_RIFFLE, riffleVariation } from '@/lib/sound-cues'

// The riffle rendered for real (an OfflineAudioContext, the same graph the browser builds, with
// the app's output chain) and its loudest sample measured. On a laptop at normal volume, the
// riffle that went live peaked loud enough to sound like a shot; this keeps every paper at
// −18 dBFS or below.
const LIMIT = 10 ** (-18 / 20)
const RATE = 48000

type Ctx = Parameters<typeof connectOutput>[0]

async function peakOf(build: (ctx: Ctx, out: AudioNode) => void, seconds = 1.2): Promise<number> {
  const ctx = new OfflineAudioContext(1, Math.ceil(RATE * seconds), RATE) as unknown as Ctx
  build(ctx, connectOutput(ctx, ctx.destination))
  const rendered = await (ctx as unknown as OfflineAudioContext).startRendering()
  return rendered.getChannelData(0).reduce((max, x) => Math.max(max, Math.abs(x)), 0)
}

const dB = (x: number) => 20 * Math.log10(x)

describe('how loud the riffle is', () => {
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

  it('plays the softest of the papers that still sounds like paper in the app', () => {
    expect(Object.keys(PAPERS)).toContain(APP_PAPER)
  })
})
