// Measures the room around the board at its largest (the automatic size, which is the maximum the
// handle allows) on the three screens with a board: the lesson, /play and the puzzles. Per screen
// and window it writes the board's side, the margins around it (to the sidebar, the top, the
// bottom, the panel beside it, the right edge), whether the page scrolls and whether the panel's
// buttons are in view. Logged in as the demo student. Prints at 1280x720 and 1920x1080.
// Usage: BASE=http://localhost:3297 LESSON=<id> OUT=<folder> TAG=antes|depois node medir-espaco.cjs
// (needs `playwright` resolvable, e.g. NODE_PATH=<folder>/node_modules). Writes <OUT>/<TAG>.json.
// Exit 1 if a page scrolls or a panel's buttons are off screen.
const { chromium } = require('playwright')
const { writeFileSync } = require('node:fs')

const BASE = process.env.BASE || 'http://localhost:3297'
const LESSON = process.env.LESSON
const OUT = process.env.OUT || '.'
const TAG = process.env.TAG || 'depois'
if (!LESSON) {
  console.error('LESSON=<id> is required')
  process.exit(2)
}

const SIZES = [[1280, 720], [1440, 900], [1920, 1080]]
const SHOTS = new Set(['1280x720', '1920x1080'])
const SCREENS = [
  { name: 'licao', path: `/lessons/${LESSON}`, ready: { role: 'button', name: /Próximo lance/ } },
  { name: 'play', path: '/play', ready: null },
  { name: 'puzzle', path: '/treino/jogar', ready: null },
]

// Runs in the page. The board is the element the resize handle sits in (frame included).
const measure = () => {
  const handle = document.querySelector('[data-board-resize]')
  const board = handle?.parentElement?.getBoundingClientRect()
  const side = document.querySelector('.wood-side')?.getBoundingClientRect()
  const panel =
    document.querySelector('[data-lesson-sheet] > section') ??
    document.querySelector('figure + section') ??
    document.querySelector('[data-play-panel], [class*="min-w-\[18rem\]"]')
  const panelBox = panel?.getBoundingClientRect()
  // The board column's lowest point (caption, player bar) and highest (back link, player bar).
  const column = handle?.closest('figure') ?? handle?.closest('.flex-col')
  const columnBox = column?.getBoundingClientRect()
  const buttons = [...(panel?.querySelectorAll('button') ?? [])].filter((b) => b.getClientRects().length)
  const visible = (r) => r.top >= 0 && r.bottom <= window.innerHeight + 0.5
  const doc = document.scrollingElement
  const round = (n) => (n === undefined || n === null ? null : Math.round(n))
  return {
    board: round(board?.width),
    left: round(board && side ? board.left - side.right : board?.left),
    top: round(board?.top),
    bottom: round(board ? window.innerHeight - board.bottom : null),
    columnBottom: round(columnBox ? window.innerHeight - columnBox.bottom : null),
    gap: round(board && panelBox ? panelBox.left - board.right : null),
    right: round(panelBox ? window.innerWidth - panelBox.right : null),
    panel: round(panelBox?.width),
    scrolls: doc.scrollHeight > window.innerHeight,
    scrollHeight: doc.scrollHeight,
    buttons: buttons.length,
    buttonsInView: buttons.length === 0 || buttons.every((b) => visible(b.getBoundingClientRect())),
  }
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

  const rows = []
  let failed = false
  for (const [width, height] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width, height }, storageState: state, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    for (const screen of SCREENS) {
      await page.goto(`${BASE}${screen.path}`, { timeout: 120000, waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
      if (screen.ready) await page.getByRole(screen.ready.role, { name: screen.ready.name }).first().waitFor({ timeout: 60000 })
      await page.locator('[data-board-resize]').first().waitFor({ timeout: 60000 })
      await page.waitForTimeout(800)
      const m = await page.evaluate(measure)
      const row = { tela: screen.name, janela: `${width}x${height}`, ...m }
      rows.push(row)
      if (m.scrolls || !m.buttonsInView) failed = true
      console.log(JSON.stringify(row))
      if (SHOTS.has(`${width}x${height}`)) await page.screenshot({ path: `${OUT}/${TAG}-${screen.name}-${width}x${height}.png` })
    }
    await ctx.close()
  }
  writeFileSync(`${OUT}/${TAG}.json`, JSON.stringify(rows, null, 2))
  await browser.close()
  process.exit(failed ? 1 : 0)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
