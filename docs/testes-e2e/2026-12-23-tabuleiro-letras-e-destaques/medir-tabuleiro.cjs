// Measures the board of the lesson and of the landing in a headless browser: every file letter and
// rank number must be drawn inside its own square (checked on the text's own box, not on the
// element's), the board must sit centred on the walnut frame with no light strip, and only the two
// squares of the last move may be lit (in the demonstration, in the practice, after a wrong move).
// The squares go from 29 px (the thumbnail of the end screen) to the notebook's.
// Usage: BASE=http://localhost:3000 WHITE=<lesson id> BLACK=<lesson id> OUT=<folder for prints> TAG=antes|depois node medir-tabuleiro.cjs
// WHITE is a lesson that opens with 1.d4 e5 from the student's side; BLACK, any lesson played with Black.
// (needs `playwright-core` resolvable, e.g. NODE_PATH=<folder>/node_modules, and Chrome). Exit 1 if any case fails.
const { chromium } = require('playwright-core')

const { BASE = 'http://localhost:3000', WHITE, BLACK, OUT = '', TAG = 'depois', EMAIL = 'aluno@chess.dev', PASSWORD = 'aluno123' } = process.env
if (!WHITE || !BLACK) {
  console.error('WHITE=<lesson id> and BLACK=<lesson id> are required')
  process.exit(2)
}

const SIZES = [[360, 740], [390, 844], [1280, 720], [1440, 900]]
const BOARD_WIDTHS = [240, 300, 350, 420, 520]
let failures = 0
const report = (ok, name, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${name}${detail ? `  ${detail}` : ''}`)
}

// Runs in the page: which square each coordinate is drawn on, and whether its text fits there.
const readBoard = () => {
  const wrap = [...document.querySelectorAll('.cg-wrap')].find((el) => el.querySelector('coords'))
  const board = wrap.querySelector('cg-container').getBoundingClientRect()
  const side = board.width / 8
  const white = wrap.classList.contains('orientation-white')
  const wrong = []
  for (const coord of wrap.querySelectorAll('coords coord')) {
    const range = document.createRange()
    range.selectNodeContents(coord)
    const box = range.getBoundingClientRect()
    const isFile = coord.parentElement.classList.contains('files')
    const name = coord.textContent
    const index = isFile ? 'abcdefgh'.indexOf(name) : Number(name) - 1
    // Its own cell along the axis it names, and the board's near edge along the other.
    const column = isFile ? (white ? index : 7 - index) : 0
    const row = isFile ? 7 : white ? 7 - index : index
    const left = board.left + column * side
    const top = board.top + row * side
    const middle = (box.top + box.bottom) / 2
    const half = parseFloat(getComputedStyle(coord).fontSize) * 0.45
    const fits = box.left >= left - 0.5 && box.right <= left + side + 0.5 && middle - half >= top - 0.5 && middle + half <= top + side + 0.5
    if (!fits) {
      const c = Math.floor(((box.left + box.right) / 2 - board.left) / side)
      const r = Math.floor((middle - board.top) / side)
      wrong.push(`${name}->${isFile ? 'abcdefgh'[white ? c : 7 - c] ?? 'fora' : white ? 8 - r : r + 1}`)
    }
  }
  const outer = wrap.getBoundingClientRect()
  // The colour behind the strip left when the board is rounded to whole pixels per square.
  let behind = wrap
  while (behind && getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') behind = behind.parentElement
  const probe = document.createElement('i')
  probe.style.color = 'var(--board-frame)'
  document.body.append(probe)
  const frame = getComputedStyle(probe).color
  probe.remove()
  return {
    white,
    square: Math.round(side * 10) / 10,
    font: getComputedStyle(wrap.querySelector('coords')).fontSize,
    wrong,
    strips: [board.left - outer.left, outer.right - board.right, board.top - outer.top, outer.bottom - board.bottom].map((n) => Math.round(n * 10) / 10),
    onFrame: getComputedStyle(behind).backgroundColor === frame,
    scrolls: document.scrollingElement.scrollHeight > innerHeight,
  }
}

const lit = (page) => page.evaluate(() => [...document.querySelectorAll('cg-board square.last-move')].map((s) => s.cgKey).sort().join(' '))

async function play(page, from, to) {
  for (const square of [from, to]) {
    const point = await page.evaluate((name) => {
      const board = document.querySelector('cg-board').getBoundingClientRect()
      const white = document.querySelector('cg-board').closest('.cg-wrap').classList.contains('orientation-white')
      const column = 'abcdefgh'.indexOf(name[0])
      const row = Number(name[1]) - 1
      return { x: board.left + ((white ? column : 7 - column) + 0.5) * (board.width / 8), y: board.top + ((white ? 7 - row : row) + 0.5) * (board.height / 8) }
    }, square)
    await page.mouse.click(point.x, point.y)
    await page.waitForTimeout(60)
  }
}

function judge(name, m) {
  report(m.wrong.length === 0, `${name}: letras e números na própria casa`, `casa ${m.square}px, letra ${m.font}${m.wrong.length ? `, erradas: ${m.wrong.join(' ')}` : ''}`)
  const [left, right, top, bottom] = m.strips
  report((m.onFrame || m.strips.every((s) => s === 0)) && Math.abs(left - right) <= 0.5 && Math.abs(top - bottom) <= 0.5, `${name}: sem filete claro`, `sobras ${m.strips.join('/')}, fundo ${m.onFrame ? 'da moldura' : 'claro'}`)
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const open = async ([width, height], theme, state) => {
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, storageState: state, isMobile: width < 500, hasTouch: width < 500, deviceScaleFactor: width < 500 ? 2 : 1 })
    return ctx.newPage()
  }
  const go = async (page, path) => {
    await page.goto(BASE + path, { waitUntil: 'load', timeout: 120000 })
    await page.waitForSelector('cg-board piece', { timeout: 120000 })
    await page.waitForTimeout(1200)
  }
  const print = (page, name) => (OUT ? page.screenshot({ path: `${OUT}/${name}-${TAG}.png` }) : null)

  const login = await open([1280, 720], 'light')
  await login.goto(`${BASE}/login`, { timeout: 120000 })
  await login.waitForTimeout(1500)
  await login.fill('input[name=email]', EMAIL)
  await login.fill('input[name=password]', PASSWORD)
  await Promise.all([login.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }), login.click('button[type=submit]')])
  const state = await login.context().storageState()
  await login.context().close()

  for (const size of SIZES) {
    const tag = size.join('x')
    for (const [side, lesson] of [['brancas', WHITE], ['pretas', BLACK]]) {
      for (const theme of ['light', 'dark']) {
        const page = await open(size, theme, state)
        await go(page, `/lessons/${lesson}`)
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(600)
        const m = await page.evaluate(readBoard)
        report(m.white === (side === 'brancas'), `lição ${tag} ${side} ${theme}: tabuleiro virado para o aluno`)
        if (theme === 'light') judge(`lição ${tag} ${side}`, m)
        if (size[0] >= 1280) report(!m.scrolls, `lição ${tag} ${side} ${theme}: cabe sem rolar`)
        await print(page, `licao-${tag}-${side}-${theme}`)
        if (theme === 'light' && size[0] === 390) {
          for (const width of BOARD_WIDTHS) {
            await page.evaluate((w) => { document.querySelector('[data-lesson-board] > div').style.cssText = `width:${w}px;max-width:none;flex:none` }, width)
            await page.waitForTimeout(250)
            judge(`tabuleiro de ${width}px ${side}`, await page.evaluate(readBoard))
          }
        }
        await page.context().close()
      }
    }
    if (size[0] < 500) {
      const page = await open(size, 'light')
      await go(page, '/')
      judge(`landing ${tag}`, await page.evaluate(readBoard))
      await print(page, `landing-${tag}`)
      await page.context().close()
    }
  }

  // The lit squares.
  const page = await open([1280, 720], 'light', state)
  await go(page, `/lessons/${WHITE}`)
  const expectLit = async (name, expected) => {
    const found = await lit(page)
    report(found === expected, `${name}: acesas "${expected}"`, found === expected ? '' : `acesas "${found}"`)
  }
  await expectLit('demonstração, antes do 1º lance', '')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(500)
  await expectLit('demonstração, 1.d4', 'd2 d4')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(500)
  await expectLit('demonstração, 1...e5', 'e5 e7')
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(500)
  await expectLit('demonstração, voltando um lance', 'd2 d4')
  await page.locator('button:visible', { hasText: /ir para a prática/i }).first().click()
  await page.waitForTimeout(800)
  await expectLit('prática, posição inicial', '')
  await play(page, 'a2', 'a4')
  await page.waitForTimeout(600)
  await expectLit('prática, lance errado devolvido', '')
  await play(page, 'd2', 'd4')
  await page.waitForTimeout(1000)
  await expectLit('prática, depois da resposta', 'e5 e7')
  await play(page, 'a2', 'a4')
  await page.waitForTimeout(600)
  await expectLit('prática, erro depois da resposta', 'e5 e7')
  await play(page, 'h2', 'h4')
  await page.waitForTimeout(600)
  await expectLit('prática, segundo erro seguido', 'e5 e7')
  await print(page, 'erro-1280x720')
  await browser.close()
  console.log(failures === 0 ? 'tudo certo' : `${failures} falha(s)`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
