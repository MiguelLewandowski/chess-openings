// Renders each sound offline (OfflineAudioContext in place of AudioContext) and measures it:
// peak, RMS, spectral centroid and share of energy above 2 kHz. Usage: node medir.cjs <page.html> <old.js>
const path = require('path')
const { chromium } = require(path.join(process.env.PW_DIR, 'node_modules', 'playwright'))
const fs = require('fs')
const page_ = 'file:///' + process.argv[2].replace(/\\/g, '/')
const oldJs = fs.readFileSync(process.argv[3], 'utf8')
const EXE = process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-win64/chrome-headless-shell.exe'
const INIT = `
  window.__ctxs = [];
  class Fake extends OfflineAudioContext {
    constructor() { super(1, 48000 * 1.6, 48000); window.__ctxs.push(this) }
    resume() { return Promise.resolve() }
  }
  window.AudioContext = Fake;
  window.__played = [];
  window.addEventListener('chess-openings:sound-played', (e) => window.__played.push(e.detail));
`
const ANALYSE = async () => {
  const buf = await window.__ctxs[window.__ctxs.length - 1].startRendering()
  const x = buf.getChannelData(0)
  let peak = 0, sum = 0, last = 0
  for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > peak) peak = a; sum += x[i] * x[i]; if (a > 0.001) last = i }
  const N = 16384, re = new Float64Array(N), im = new Float64Array(N)
  for (let i = 0; i < N; i++) re[i] = (x[i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)))
  for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
  for (let len = 2; len <= N; len <<= 1) { const ang = (-2 * Math.PI) / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const wr = Math.cos(ang * k), wi = Math.sin(ang * k); const ur = re[i + k], ui = im[i + k]; const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi, vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi } }
  let num = 0, den = 0, high = 0, mid = 0
  for (let k = 1; k < N / 2; k++) { const f = (k * 48000) / N, p = re[k] * re[k] + im[k] * im[k]; num += f * p; den += p; if (f > 2000) high += p; if (f >= 300 && f <= 2000) mid += p }
  return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / x.length).toFixed(4), centroidHz: Math.round(num / den), acima2kHz: +((100 * high) / den).toFixed(2) + '%', faixa300a2k: Math.round((100 * mid) / den) + '%', duracaoMs: Math.round((last / 48000) * 1000) }
}
;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })
  const rows = []
  const run = async (label, trigger) => {
    const page = await browser.newPage()
    await page.addInitScript(INIT)
    await page.goto(page_)
    await page.mouse.click(5, 5) // a gesture, as a student's first touch
    await trigger(page)
    const r = await page.evaluate(ANALYSE)
    r.evento = await page.evaluate(() => window.__played.join(','))
    rows.push({ som: label, ...r })
    await page.close()
  }
  const NEW = [
    ['lance', "casaSounds.sounds.move('move')"], ['lance adversário', "casaSounds.sounds.move('move',{opponent:true})"],
    ['captura', "casaSounds.sounds.move('capture')"], ['roque', "casaSounds.sounds.move('castle')"],
    ['xeque', "casaSounds.sounds.move('check')"], ['promoção', "casaSounds.sounds.move('promote')"],
    ['erro', 'casaSounds.sounds.wrong()'], ['acerto combo 1', 'casaSounds.sounds.correct(1)'], ['acerto combo 8', 'casaSounds.sounds.correct(8)'],
    ['fim da linha', 'casaSounds.sounds.complete()'], ['meta/nível', 'casaSounds.sounds.fanfare()'], ['fim de partida', 'casaSounds.sounds.gameEnd()'],
  ]
  for (const [l, c] of NEW) await run('NOVO ' + l, (p) => p.evaluate(c))
  const OLD = [['acerto combo 1', 'oldSounds.correct(1)'], ['acerto combo 8', 'oldSounds.correct(8)'], ['erro', 'oldSounds.wrong()'], ['fim da linha', 'oldSounds.complete()'], ['meta/nível', 'oldSounds.fanfare()']]
  for (const [l, c] of OLD) await run('ANTIGO ' + l, async (p) => { await p.addScriptTag({ content: oldJs }); await p.evaluate(c) })
  console.table(rows)
  if (process.env.JSON) fs.writeFileSync(process.env.JSON, JSON.stringify(rows, null, 2))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
