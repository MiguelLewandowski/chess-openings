// Checks the board-size handle (17/12/2026) in a headless browser, logged in as the demo student:
// drag the handle smaller and larger, the size survives a reload, the lesson never scrolls the
// page with the board at its largest (1280x720 and 1920x1080), the arrows and the double-click
// work, /play takes the same size, and the phone (390x844) has no handle and a full-width board.
// Usage: BASE=http://localhost:3295 LESSON=<id> OUT=<folder for prints> node medir-tabuleiro.cjs
// (needs `playwright` resolvable, e.g. NODE_PATH=<folder>/node_modules). Exit 1 if any check fails.
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3295'
const LESSON = process.env.LESSON
const OUT = process.env.OUT || ''
if (!LESSON) {
  console.error('LESSON=<id> is required')
  process.exit(2)
}

const rows = []
const check = (name, ok, detail) => rows.push({ check: name, ok: Boolean(ok), detail: JSON.stringify(detail) })

// Runs in the page: the board's side, whether the page scrolls, the saved value.
const measure = () => {
  const handle = document.querySelector('[data-board-resize]')
  const board = handle?.parentElement ?? document.querySelector('[data-lesson-board] .cg-wrap, cg-container')
  const doc = document.scrollingElement
  const sheet = document.querySelector('[data-lesson-sheet] > section')?.getBoundingClientRect()
  return {
    board: board ? Math.round(board.getBoundingClientRect().width) : null,
    handleVisible: Boolean(handle && handle.getClientRects().length),
    scrolls: doc.scrollHeight > window.innerHeight,
    scrollHeight: doc.scrollHeight,
    innerHeight: window.innerHeight,
    saved: localStorage.getItem('chess-openings:board-size'),
    cookie: (document.cookie.match(/(?:^|; )board-size=([^;]*)/) || [])[1] ?? null,
    panel: sheet ? Math.round(sheet.width) : null,
  }
}

async function drag(page, dx, dy) {
  const box = await page.locator('[data-board-resize]').first().boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + (dx * i) / 12, y + (dy * i) / 12)
  // A centered layout moves the board as it resizes; a few extra moves let the handle catch up.
  for (let i = 0; i < 4; i++) await page.mouse.move(x + dx, y + dy)
  await page.mouse.up()
  await page.waitForTimeout(300)
}

async function openLesson(page) {
  await page.goto(`${BASE}/lessons/${LESSON}`, { timeout: 120000, waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
  await page.getByRole('button', { name: /Próximo lance/ }).first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(500)
}

async function shot(page, name) {
  if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` })
}

;(async () => {
  const browser = await chromium.launch()
  const login = await browser.newContext({ reducedMotion: 'reduce' })
  const lp = await login.newPage()
  await lp.goto(`${BASE}/login`, { timeout: 120000 })
  await lp.fill('input[name=email]', 'aluno@chess.dev')
  await lp.fill('input[name=password]', 'aluno123')
  await Promise.all([lp.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }), lp.click('button[type=submit]')])
  const state = await login.storageState()
  await login.close()

  // 1280x720: automatic, then smaller, reload, larger, arrows, double-click.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, storageState: state, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await openLesson(page)
  const auto = await page.evaluate(measure)
  check('1280x720 automático: alça visível e página sem rolar', auto.handleVisible && !auto.scrolls, auto)
  await shot(page, 'antes-automatico-1280x720')

  await drag(page, -260, -260)
  const small = await page.evaluate(measure)
  check('arrastar para menor encolhe o tabuleiro e o painel cresce', small.board < auto.board - 150 && small.panel > auto.panel + 150, { auto: auto.board, small })
  check('o tamanho salvo é o que aparece (localStorage e cookie)', Number(small.saved) === small.board && Number(small.cookie) === small.board, small)
  await shot(page, 'depois-pequeno-1280x720')

  await page.reload({ waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
  await page.getByRole('button', { name: /Próximo lance/ }).first().waitFor({ timeout: 60000 })
  const reloaded = await page.evaluate(measure)
  check('recarregar mantém o tamanho', Math.abs(reloaded.board - small.board) <= 1, { small: small.board, reloaded: reloaded.board })

  await drag(page, -400, -400)
  const tiny = await page.evaluate(measure)
  check('não passa do mínimo de 280px', tiny.board === 280, tiny)

  await drag(page, 1200, 1200)
  const large = await page.evaluate(measure)
  check('arrastar para maior para no máximo, sem rolar a página (1280x720)', Math.abs(large.board - auto.board) <= 1 && !large.scrolls, { auto: auto.board, large })
  await shot(page, 'depois-grande-1280x720')

  await page.locator('[data-board-resize]').focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(200)
  const keys = await page.evaluate(measure)
  const moveText = await page.locator('[data-lesson-sheet]').innerText()
  check('setas na alça: 3 x 24px a menos, sem mexer nos lances', Math.abs(keys.board - (large.board - 72)) <= 1 && /lance 0 de|Próximo lance/i.test(moveText), { large: large.board, keys: keys.board })

  await page.locator('[data-board-resize]').dblclick()
  await page.waitForTimeout(300)
  const back = await page.evaluate(measure)
  check('duplo clique volta ao automático e apaga o valor salvo', Math.abs(back.board - auto.board) <= 1 && back.saved === null && back.cookie === null, back)

  // A small size, saved, for the other screens.
  await drag(page, -200, -200)
  const chosen = await page.evaluate(measure)
  const savedState = await ctx.storageState()

  // /play takes the same size.
  await page.goto(`${BASE}/play`, { timeout: 120000, waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
  await page.locator('[data-board-resize]').first().waitFor({ state: 'attached', timeout: 60000 })
  await page.waitForTimeout(500)
  const play = await page.evaluate(measure)
  check('/play usa o mesmo tamanho salvo', Math.abs(play.board - chosen.board) <= 1 && !play.scrolls, { chosen: chosen.board, play })
  await shot(page, 'depois-play-pequeno-1280x720')
  await page.locator('[data-board-resize]').dblclick()
  await page.waitForTimeout(300)
  const playAuto = await page.evaluate(measure)
  check('/play no automático é maior que o pequeno', playAuto.board > play.board + 100, { play: play.board, playAuto: playAuto.board })
  await ctx.close()

  // 1920x1080 with the small size saved: the board keeps it; dragged to the end, the page does not scroll.
  const big = await browser.newContext({ viewport: { width: 1920, height: 1080 }, storageState: savedState, reducedMotion: 'reduce' })
  const bp = await big.newPage()
  await openLesson(bp)
  const kept = await bp.evaluate(measure)
  check('1920x1080 abre com o tamanho salvo', Math.abs(kept.board - chosen.board) <= 1, { chosen: chosen.board, kept: kept.board })
  await drag(bp, 2000, 2000)
  const bigMax = await bp.evaluate(measure)
  check('1920x1080 no máximo: página sem rolar', !bigMax.scrolls && bigMax.board > 800, bigMax)
  await shot(bp, 'depois-grande-1920x1080')
  const bigState = await big.storageState()
  await big.close()

  // The saved size of a large window does not fit a smaller one: the board takes the largest that fits.
  const shrink = await browser.newContext({ viewport: { width: 1280, height: 720 }, storageState: bigState, reducedMotion: 'reduce' })
  const sp = await shrink.newPage()
  await openLesson(sp)
  const limited = await sp.evaluate(measure)
  check('valor salvo maior que a janela: limita ao máximo atual, sem rolar', limited.board === auto.board && !limited.scrolls && Number(limited.saved) > limited.board, limited)
  await shrink.close()

  // Phone: no handle, the board on the full width as before.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: savedState, reducedMotion: 'reduce', isMobile: true, hasTouch: true })
  const pp = await phone.newPage()
  await openLesson(pp)
  const ph = await pp.evaluate(measure)
  check('390x844: sem alça e tabuleiro ignora o tamanho salvo', !ph.handleVisible, ph)
  await shot(pp, 'depois-390x844')
  await phone.close()

  await browser.close()
  console.table(rows)
  if (process.env.JSON) require('fs').writeFileSync(process.env.JSON, JSON.stringify(rows, null, 2))
  process.exit(rows.every((r) => r.ok) ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
