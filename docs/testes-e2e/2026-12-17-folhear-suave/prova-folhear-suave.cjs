// Prova do folhear macio: com animações reduzidas (prefers-reduced-motion: reduce, como no
// Windows do dono) as folhas viram, no hover e no toque, na página inicial e na biblioteca; o
// carrossel andando sozinho não folheia; o pico de cada folhear da página de audição, renderizado
// com OfflineAudioContext no próprio Chromium.
// Uso: PW_DIR=<pasta com playwright> BASE=http://localhost:3490 node prova-folhear-suave.cjs
const path = require('path')
const fs = require('fs')
const { chromium } = require(path.join(process.env.PW_DIR, 'node_modules', 'playwright'))
const BASE = process.env.BASE || 'http://localhost:3490'
const OUT = process.env.OUT || __dirname
const AUDICAO = path.resolve(__dirname, '../../estudio/prototipos/sons/folhear-e-mate.html')
const EXE = process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-win64/chrome-headless-shell.exe'
// The headless shell says the page was clicked from the start; a real Chrome says no until the
// first click, tap or key. The stub gives the page a real browser's answer.
const INIT = `
  let active = false;
  for (const t of ['pointerdown', 'mousedown', 'keydown', 'touchstart', 'touchend']) window.addEventListener(t, () => { active = true }, true);
  Object.defineProperty(Navigator.prototype, 'userActivation', { get: () => ({ hasBeenActive: active, isActive: active }) });
  window.__sons = []; window.__ctx = 0;
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(o) { super(o); window.__ctx++ } };
  window.addEventListener('chess-openings:sound-played', (e) => window.__sons.push(e.detail));
`
const results = []
const check = (nome, ok, detalhe) => { results.push({ ok, nome, detalhe }); console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome} :: ${detalhe}`) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const errors = []
const watch = (page, label) => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`) })
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`))
}

async function visibleBook(page, root) {
  return page.evaluateHandle((root) => {
    const books = Array.from(document.querySelectorAll(`${root} .shelf-book`))
    const w = window.innerWidth
    return books.find((b) => { const r = b.getBoundingClientRect(); return r.left > w * 0.3 && r.right < w * 0.85 && r.top > 0 }) ||
      books.find((b) => { const r = b.getBoundingClientRect(); return r.left > 20 && r.right < w - 20 && r.top > 0 })
  }, root)
}
function leafState(book) {
  return book.evaluate((b) => Array.from(b.querySelectorAll('.leaf')).sort((x, y) => Number(x.dataset.slot) - Number(y.dataset.slot)).map((l) => {
    const m = new DOMMatrix(getComputedStyle(l).transform)
    return { skip: l.hasAttribute('data-skip'), angle: Math.round((Math.atan2(-m.m13, m.m11) * 180) / Math.PI), visible: getComputedStyle(l).visibility }
  }))
}
const SLOW = 10
async function slowMotion(page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW })
  return () => cdp.send('Animation.setPlaybackRate', { playbackRate: 1 })
}
async function shots(page, book, prefix, times) {
  const box = await book.boundingBox()
  const clip = { x: Math.max(0, box.x - box.width * 1.3), y: Math.max(0, box.y - 60), width: Math.min(page.viewportSize().width, box.width * 2.8), height: box.height + 120 }
  const start = Date.now()
  const states = []
  for (const t of times) {
    await wait(Math.max(0, t * SLOW - (Date.now() - start)))
    await page.screenshot({ path: path.join(OUT, `${prefix}-${String(t).padStart(3, '0')}ms.png`), clip })
    states.push(`${t}ms:${(await leafState(book)).filter((l) => !l.skip && l.angle < -60).length}`)
  }
  return states
}
async function login(page) {
  await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 120000 })
  await page.fill('input[name=email]', 'aluno@chess.dev')
  await page.fill('input[name=password]', 'aluno123')
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 }), page.click('button[type=submit]')])
}
const reduced = (page) => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })

  // 1. Reduced motion: the landing (mouse, 1280; touch, 390) and the library (mouse, 1280).
  const cases = [
    { nome: 'Página inicial 1280, mouse', url: '/', root: '.shelf-viewport', vp: { width: 1280, height: 720 }, touch: false, prefix: 'reduzido-inicial-1280' },
    { nome: 'Página inicial 390, toque', url: '/', root: '.shelf-viewport', vp: { width: 390, height: 844 }, touch: true, prefix: 'reduzido-inicial-390' },
    { nome: 'Biblioteca 1280, mouse', url: '/openings', root: '.library-row', vp: { width: 1280, height: 720 }, touch: false, prefix: 'reduzido-biblioteca-1280', login: true },
  ]
  for (const c of cases) {
    const ctx = await browser.newContext({ viewport: c.vp, hasTouch: c.touch, isMobile: c.touch, deviceScaleFactor: c.touch ? 2 : 1, reducedMotion: 'reduce' })
    await ctx.addInitScript(INIT)
    const page = await ctx.newPage()
    watch(page, c.prefix)
    if (c.login) await login(page)
    await page.goto(BASE + c.url, { waitUntil: 'load', timeout: 120000 })
    if (!c.touch) await page.keyboard.press('Shift')
    await page.locator(c.root).first().scrollIntoViewIfNeeded()
    await wait(800)
    const book = await visibleBook(page, c.root)
    const box = await book.boundingBox()
    const normal = await slowMotion(page)
    if (c.touch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    else await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
    const states = await shots(page, book, c.prefix, [150, 300, 450, 600, 900])
    await normal()
    const used = (await leafState(book)).filter((l) => !l.skip)
    check(`${c.nome}, animações reduzidas: 7–8 folhas viram`, (await reduced(page)) && used.length >= 7 && used.length <= 8 && used.every((l) => l.angle < -100 && l.visible === 'visible'), `reduced=${await reduced(page)}, folhas=${used.length}, ${states.join(' ')}`)
    check(`${c.nome}, animações reduzidas: som de folhear`, (await page.evaluate(() => window.__sons)).includes('page-turn'), `sons=${JSON.stringify(await page.evaluate(() => window.__sons))}`)
    await ctx.close()
  }

  // 2. Normal motion: the row cruises by itself; with the pointer away, no book riffles and no
  //    page-turn sounds (after a first click, so sound could play).
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    await ctx.addInitScript(INIT)
    const page = await ctx.newPage()
    watch(page, 'carrossel')
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 })
    await page.mouse.click(10, 10)
    await page.locator('.shelf-viewport').scrollIntoViewIfNeeded()
    const box = await page.locator('.shelf-viewport').boundingBox()
    await page.mouse.move(640, Math.max(5, box.y - 200))
    await wait(2500)
    const before = await page.evaluate(() => getComputedStyle(document.querySelector('.shelf-track')).transform)
    let turned = 0
    for (let i = 0; i < 12; i++) {
      await wait(400)
      turned = Math.max(turned, await page.evaluate(() => Array.from(document.querySelectorAll('.shelf-book .leaf')).filter((l) => {
        const m = new DOMMatrix(getComputedStyle(l).transform)
        return Math.atan2(-m.m13, m.m11) * 180 / Math.PI < -30
      }).length))
    }
    const after = await page.evaluate(() => getComputedStyle(document.querySelector('.shelf-track')).transform)
    const sons = await page.evaluate(() => window.__sons)
    check('Carrossel andando sozinho não folheia nem toca', before !== after && turned === 0 && !sons.includes('page-turn'), `andou=${before !== after}, folhas viradas=${turned}, sons=${JSON.stringify(sons)}`)
    await ctx.close()
  }

  // 3. The listening page: every riffle rendered offline, its peak in dBFS.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await ctx.newPage()
    watch(page, 'audicao')
    await page.goto('file:///' + AUDICAO.replace(/\\/g, '/'))
    // Peak (the loudest sample), loudness (RMS over the sound) and onset (the largest jump, in
    // dB, of a 1 ms RMS against the one 3 ms before: a dry click jumps from silence in a
    // millisecond, a soft fade-in climbs over ten). Worst of 6 renders of each.
    const measures = await page.evaluate(async () => {
      const kinds = {
        'no ar (capa dura)': (t) => riffle(t, 'hardcover'),
        sussurro: (t) => riffleSoft(t, 'sussurro'),
        macio: (t) => riffleSoft(t, 'macio'),
        papel: (t) => riffleSoft(t, 'papel'),
        'lance de madeira (referência)': (t) => knock(t, {}),
      }
      const dB = (x) => Math.round(20 * Math.log10(x) * 10) / 10
      const result = {}
      for (const [name, play] of Object.entries(kinds)) {
        let peak = 0, rms = 0, onset = 0
        for (let run = 0; run < 6; run++) {
          ctx = new OfflineAudioContext(1, 48000 * 1.2, 48000)
          const ceiling = ctx.createBiquadFilter(); ceiling.type = 'lowpass'; ceiling.frequency.value = 2400; ceiling.Q.value = 0.5
          const master = ctx.createGain(); master.gain.value = 0.8
          ceiling.connect(master).connect(ctx.destination); out = ceiling
          noise = null; longNoise = null
          play(0.01)
          const data = (await ctx.startRendering()).getChannelData(0)
          let p = 0, sum = 0, n = 0
          const win = 48, windows = []
          for (let i = 0; i < data.length; i++) { const x = Math.abs(data[i]); p = Math.max(p, x) }
          for (let i = 0; i + win <= data.length; i += win) {
            let e = 0
            for (let j = i; j < i + win; j++) e += data[j] * data[j]
            windows.push(Math.sqrt(e / win))
          }
          const floor = p * 0.02
          for (const w of windows) if (w > floor) { sum += w * w; n++ }
          let jump = 0
          for (let i = 3; i < windows.length; i++) if (windows[i] > floor) jump = Math.max(jump, 20 * Math.log10(windows[i] / Math.max(windows[i - 3], floor)))
          peak = Math.max(peak, p); rms = Math.max(rms, Math.sqrt(sum / Math.max(1, n))); onset = Math.max(onset, jump)
        }
        result[name] = { picoDbfs: dB(peak), rmsDbfs: dB(rms), ataqueDb: Math.round(onset * 10) / 10 }
      }
      return result
    })
    const limit = -18
    const live = measures['no ar (capa dura)']
    const soft = ['sussurro', 'macio', 'papel'].map((k) => measures[k])
    check('Página de audição: os três macios ficam em −18 dBFS de pico ou menos', soft.every((m) => m.picoDbfs <= limit), JSON.stringify(Object.fromEntries(Object.entries(measures).map(([k, v]) => [k, v.picoDbfs]))))
    check('Página de audição: os três macios soam mais baixo que o que está no ar (RMS)', soft.every((m) => m.rmsDbfs < live.rmsDbfs), JSON.stringify(Object.fromEntries(Object.entries(measures).map(([k, v]) => [k, v.rmsDbfs]))))
    check('Página de audição: os macios não têm estalo (ataque bem menor que o do que está no ar)', soft.every((m) => m.ataqueDb < live.ataqueDb - 6), JSON.stringify(Object.fromEntries(Object.entries(measures).map(([k, v]) => [k, v.ataqueDb]))))
    fs.writeFileSync(path.join(OUT, 'medidas.json'), JSON.stringify(measures, null, 2))
    await page.screenshot({ path: path.join(OUT, 'audicao-1280.png') })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: path.join(OUT, 'audicao-390.png') })
    await ctx.close()
  }

  const relevant = errors.filter((e) => !/Failed to load resource|favicon|net::ERR/.test(e))
  check('Sem erro no console nem exceção na página', relevant.length === 0, relevant.length ? relevant.slice(0, 5).join(' | ') : '0 erros')
  fs.writeFileSync(path.join(OUT, 'resultado-prova-folhear-suave.json'), JSON.stringify({ results, errors }, null, 2))
  await browser.close()
  process.exit(results.every((r) => r.ok) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
