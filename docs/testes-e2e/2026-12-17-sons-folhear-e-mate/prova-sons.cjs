// Prova no navegador do PR #155: as estantes folheiam 7–8 folhas sincronizadas com o som, o
// AudioContext só nasce depois do primeiro gesto, nada de erro no console, o mate dado pelo aluno
// toca 'mate' e o mate sofrido toca 'game-end'. Escuta o evento 'chess-openings:sound-played'.
// Uso: PW_DIR=<pasta com playwright> BASE=http://localhost:3490 node prova-sons.cjs
const path = require('path')
const fs = require('fs')
const { chromium } = require(path.join(process.env.PW_DIR, 'node_modules', 'playwright'))
const BASE = process.env.BASE || 'http://localhost:3490'
const OUT = process.env.OUT || __dirname
const EXE = process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-win64/chrome-headless-shell.exe'
// The headless shell reports navigator.userActivation.hasBeenActive = true from the start, as if
// the page had been clicked (a real Chrome says false until a click, tap or key). The stub below
// gives the page a real browser's answer: false until the first pointerdown, mousedown, keydown
// or touch.
const INIT = `
  let active = false;
  for (const t of ['pointerdown', 'mousedown', 'keydown', 'touchstart', 'touchend']) window.addEventListener(t, () => { active = true }, true);
  Object.defineProperty(Navigator.prototype, 'userActivation', { get: () => { const on = active || window.__startActive === true; return { hasBeenActive: on, isActive: on } } });
  window.__sons = []; window.__ctx = 0;
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(o) { super(o); window.__ctx++ } };
  window.addEventListener('chess-openings:sound-played', (e) => window.__sons.push(e.detail));
`
const results = []
const check = (nome, ok, detalhe) => { results.push({ ok, nome, detalhe }); console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome} :: ${detalhe}`) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const errors = []

function watch(page, label) {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`) })
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`))
}

// A book fully inside the visible strip (the landing's row moves; the library scrolls).
async function visibleBook(page, root) {
  return page.evaluateHandle((root) => {
    const books = Array.from(document.querySelectorAll(`${root} .shelf-book`))
    const w = window.innerWidth
    return books.find((b) => { const r = b.getBoundingClientRect(); return r.left > w * 0.3 && r.right < w * 0.85 && r.top > 0 }) ||
      books.find((b) => { const r = b.getBoundingClientRect(); return r.left > 20 && r.right < w - 20 && r.top > 0 })
  }, root)
}

// The leaves of a book: how many this riffle turns, their delays, and how far each has turned.
function leafState(book) {
  return book.evaluate((b) => Array.from(b.querySelectorAll('.leaf')).sort((x, y) => Number(x.dataset.slot) - Number(y.dataset.slot)).map((l) => {
    const m = new DOMMatrix(getComputedStyle(l).transform)
    // rotateY(θ): m11 = cos θ, m13 = -sin θ  → angle in degrees.
    const angle = Math.round((Math.atan2(-m.m13, m.m11) * 180) / Math.PI)
    return { slot: Number(l.dataset.slot), skip: l.hasAttribute('data-skip'), delay: l.style.getPropertyValue('--leaf-delay'), angle, visible: getComputedStyle(l).visibility }
  }))
}

// The prints are taken with every animation of the page at a tenth of its speed (DevTools'
// Animation.setPlaybackRate), so each one catches the riffle at t ms of real time.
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
    const file = `${prefix}-${String(t).padStart(3, '0')}ms.png`
    await page.screenshot({ path: path.join(OUT, file), clip })
    states.push({ t, turned: (await leafState(book)).filter((l) => !l.skip && l.angle < -60).length })
  }
  return states
}

function overflowX(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })

  // 1. Landing, 1280x720, mouse. Hover before any click: leaves turn, no sound, no AudioContext.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: OUT, size: { width: 1280, height: 720 } } })
    await ctx.addInitScript(INIT)
    const page = await ctx.newPage()
    watch(page, 'landing-1280')
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 })
    await page.locator('.shelf-viewport').scrollIntoViewIfNeeded()
    await wait(1500)
    let book = await visibleBook(page, '.shelf-viewport')
    let box = await book.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
    await wait(900)
    let leaves = await leafState(book)
    let used = leaves.filter((l) => !l.skip)
    check('Landing 1280, hover antes de clicar: folhas viram', used.length >= 7 && used.length <= 8 && used.every((l) => l.angle < -100), `folhas usadas=${used.length}, ângulos=${used.map((l) => l.angle).join(',')}`)
    check('Landing 1280, hover antes de clicar: sem som e sem AudioContext', (await page.evaluate(() => window.__ctx)) === 0 && (await page.evaluate(() => window.__sons.length)) === 0, `ctx=${await page.evaluate(() => window.__ctx)} sons=${await page.evaluate(() => window.__sons.length)}`)
    await page.mouse.move(box.x + box.width / 2, 40, { steps: 3 })
    await wait(1200)

    // The first click anywhere unlocks the audio.
    await page.mouse.click(10, 10)
    await wait(300)
    check('Primeiro clique na página cria um AudioContext', (await page.evaluate(() => window.__ctx)) === 1, `ctx=${await page.evaluate(() => window.__ctx)}`)
    await page.locator('.shelf-viewport').scrollIntoViewIfNeeded()
    await wait(1500)
    book = await visibleBook(page, '.shelf-viewport')
    box = await book.boundingBox()
    let normal = await slowMotion(page)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
    const states = await shots(page, book, 'landing-1280-hover', [120, 260, 400, 540, 700, 1000])
    await normal()
    leaves = await leafState(book)
    used = leaves.filter((l) => !l.skip)
    const delays = used.map((l) => parseInt(l.delay, 10))
    const gaps = delays.slice(1).map((d, i) => d - delays[i])
    check('Landing 1280, hover depois do clique: som de folhear tocou', (await page.evaluate(() => window.__sons)).includes('page-turn'), `sons=${JSON.stringify(await page.evaluate(() => window.__sons))}`)
    check('Folhas com o tempo do som: 7–8, começam em 160 ms e aceleram', used.length >= 7 && used.length <= 8 && delays[0] === 160 && gaps[gaps.length - 1] < gaps[0], `delays=${delays.join(',')}`)
    check('Folhas vão virando ao longo da animação', states[0].turned < states[states.length - 1].turned, states.map((s) => `${s.t}ms:${s.turned}`).join(' '))
    check('Landing 1280 sem rolagem lateral', (await overflowX(page)) <= 0, `overflow=${await overflowX(page)}`)
    await page.screenshot({ path: path.join(OUT, 'landing-1280.png') })
    const video = page.video()
    await ctx.close()
    if (video) fs.renameSync(await video.path(), path.join(OUT, 'landing-1280-hover.webm'))
  }

  // 2. Landing, 390x844, touch: the first tap opens the book, turns the leaves and sounds.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
    await ctx.addInitScript(INIT)
    const page = await ctx.newPage()
    watch(page, 'landing-390')
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 })
    await page.locator('.shelf-viewport').scrollIntoViewIfNeeded()
    await wait(1500)
    const book = await visibleBook(page, '.shelf-viewport')
    const box = await book.boundingBox()
    const normal = await slowMotion(page)
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    const states = await shots(page, book, 'landing-390-toque', [150, 300, 450, 600, 900])
    await normal()
    const used = (await leafState(book)).filter((l) => !l.skip)
    check('Landing 390, primeiro toque: livro abre e vira 7–8 folhas', (await book.evaluate((b) => b.hasAttribute('data-open'))) && used.length >= 7 && used.every((l) => l.angle < -100), `aberto=${await book.evaluate((b) => b.hasAttribute('data-open'))}, folhas=${used.length}, ${states.map((s) => `${s.t}ms:${s.turned}`).join(' ')}`)
    check('Landing 390, primeiro toque: AudioContext e som', (await page.evaluate(() => window.__ctx)) === 1 && (await page.evaluate(() => window.__sons)).includes('page-turn'), `ctx=${await page.evaluate(() => window.__ctx)} sons=${JSON.stringify(await page.evaluate(() => window.__sons))}`)
    check('Landing 390 sem rolagem lateral', (await overflowX(page)) <= 0, `overflow=${await overflowX(page)}`)
    await page.screenshot({ path: path.join(OUT, 'landing-390.png') })
    await ctx.close()
  }

  // 3. Library, logged in, 1280 (hover) and 390 (tap).
  async function login(page) {
    await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 120000 })
    await page.fill('input[name=email]', 'aluno@chess.dev')
    await page.fill('input[name=password]', 'aluno123')
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 }), page.click('button[type=submit]')])
  }
  for (const vp of [{ width: 1280, height: 720, touch: false }, { width: 390, height: 844, touch: true }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch, deviceScaleFactor: vp.touch ? 2 : 1 })
    await ctx.addInitScript(INIT)
    const page = await ctx.newPage()
    watch(page, `biblioteca-${vp.width}`)
    await login(page)
    await page.goto(BASE + '/openings', { waitUntil: 'load', timeout: 120000 })
    // page.goto loads a new document, which has had no gesture yet; in the app the student comes
    // in by clicking (same document). A key press stands for that first gesture.
    if (!vp.touch) await page.keyboard.press('Shift')
    await page.locator('.library-row').first().scrollIntoViewIfNeeded()
    await wait(800)
    const book = await visibleBook(page, '.library-row')
    const box = await book.boundingBox()
    const normal = await slowMotion(page)
    if (vp.touch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    else await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
    const states = await shots(page, book, `biblioteca-${vp.width}`, [150, 300, 450, 600, 900])
    await normal()
    const used = (await leafState(book)).filter((l) => !l.skip)
    check(`Biblioteca ${vp.width}: 7–8 folhas viram`, used.length >= 7 && used.length <= 8 && used.every((l) => l.angle < -100), `folhas=${used.length}, ${states.map((s) => `${s.t}ms:${s.turned}`).join(' ')}`)
    check(`Biblioteca ${vp.width}: som de folhear`, (await page.evaluate(() => window.__sons)).includes('page-turn'), `sons=${JSON.stringify(await page.evaluate(() => window.__sons))}`)
    check(`Biblioteca ${vp.width} sem rolagem lateral`, (await overflowX(page)) <= 0, `overflow=${await overflowX(page)}`)
    await page.screenshot({ path: path.join(OUT, `biblioteca-${vp.width}.png`) })
    await ctx.close()
  }

  // 4. Mate: a puzzle of mate in 1, the student mates in /play, the student is mated in /play.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await ctx.addInitScript(INIT)
  const page = await ctx.newPage()
  watch(page, 'mate')
  await login(page)

  async function playMove(from, to) {
    const board = page.locator('cg-board').first()
    const b = await board.boundingBox()
    const white = !(await page.locator('.cg-wrap.orientation-black').count())
    const at = (sq) => {
      const file = sq.charCodeAt(0) - 97
      const rank = Number(sq[1]) - 1
      const x = white ? file : 7 - file
      const y = white ? 7 - rank : rank
      return { x: b.x + (x + 0.5) * (b.width / 8), y: b.y + (y + 0.5) * (b.height / 8) }
    }
    const f = at(from)
    const t = at(to)
    await page.mouse.click(f.x, f.y)
    await wait(150)
    await page.mouse.click(t.x, t.y)
  }

  await page.goto(BASE + '/treino/jogar', { waitUntil: 'load', timeout: 120000 })
  await wait(2500)
  await page.evaluate(() => (window.__sons = []))
  await playMove('h5', 'f7')
  await wait(1500)
  let s = await page.evaluate(() => window.__sons)
  check('Puzzle de mate em 1: o lance do aluno toca "mate"', s.includes('mate'), `sons=${JSON.stringify(s)}`)
  await page.screenshot({ path: path.join(OUT, 'puzzle-mate-1280.png') })

  const mateFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
  await page.goto(`${BASE}/play?fen=${encodeURIComponent(mateFen)}&color=white&level=l1600`, { waitUntil: 'load', timeout: 120000 })
  await wait(2500)
  await page.evaluate(() => (window.__sons = []))
  await playMove('h5', 'f7')
  await wait(1500)
  s = await page.evaluate(() => window.__sons)
  check('Partida: o aluno dá mate e toca "mate", não "game-end"', s.includes('mate') && !s.includes('game-end'), `sons=${JSON.stringify(s)}`)
  await page.screenshot({ path: path.join(OUT, 'partida-mate-dado-1280.png') })

  // A new document per game (page.goto), and the bot moves first: no time for a gesture. Here
  // the page starts as already touched, as when the student arrives at /play by a click.
  await page.addInitScript(() => { window.__startActive = true })
  const matedFen = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2'
  let mated = null
  for (let attempt = 0; attempt < 3 && !mated; attempt++) {
    await page.goto(`${BASE}/play?fen=${encodeURIComponent(matedFen)}&color=white&level=l1600&n=${attempt}`, { waitUntil: 'load', timeout: 120000 })
    await page.evaluate(() => (window.__sons = []))
    await wait(6000)
    s = await page.evaluate(() => window.__sons)
    if (s.includes('game-end') || s.includes('mate')) mated = s
  }
  check('Partida: o aluno leva mate e toca "game-end", não "mate"', !!mated && mated.includes('game-end') && !mated.includes('mate'), `sons=${JSON.stringify(mated ?? s)}`)
  await page.screenshot({ path: path.join(OUT, 'partida-mate-sofrido-1280.png') })
  await ctx.close()

  const relevant = errors.filter((e) => !/Failed to load resource|favicon|net::ERR/.test(e))
  check('Sem erro no console nem exceção na página', relevant.length === 0, relevant.length ? relevant.slice(0, 5).join(' | ') : `0 erros (${errors.length} avisos de recurso ignorados)`)
  fs.writeFileSync(path.join(OUT, 'resultado-prova-sons.json'), JSON.stringify({ results, errors }, null, 2))
  await browser.close()
  process.exit(results.every((r) => r.ok) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
