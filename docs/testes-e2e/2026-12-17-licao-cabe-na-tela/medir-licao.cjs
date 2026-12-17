// Checks the owner's rule "the lesson fits on the screen" (17/12/2026) in a headless browser: on
// the four desktop sizes the page does not scroll (document.scrollingElement.scrollHeight equals
// innerHeight) and the lesson's actions (next move, hint) sit inside the viewport, in both stages
// (watch the line at move 2, every move of the line, practice) and both as a guest and logged in.
// On the phone (390x844) the page scrolls under the board by design; there only the actions are
// judged: they must be on screen (stuck to the bottom) without scrolling.
// Usage: BASE=http://localhost:3290 LESSON=<id> OUT=<folder for prints> TAG=antes|depois node medir-licao.cjs
// (needs `playwright` resolvable, e.g. NODE_PATH=<folder>/node_modules). Exit 1 if any case fails.
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3290'
const LESSON = process.env.LESSON
const OUT = process.env.OUT || ''
const TAG = process.env.TAG || 'depois'
if (!LESSON) {
  console.error('LESSON=<id> is required')
  process.exit(2)
}

const DESKTOP = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080]]
const PHONE = [390, 844]
const SHOTS = new Set(['1280x720', '1920x1080', '390x844'])

// Runs in the page: how tall the document is and where the actions are.
const measure = () => {
  const doc = document.scrollingElement
  const actions = [...document.querySelectorAll('[data-lesson-actions]')]
  const fallback = actions.length
    ? []
    : [...document.querySelectorAll('[data-lesson-sheet] button')].filter((b) => /Próximo lance|dica|Mostrar a peça|Mostrar o lance|Continuar/i.test(b.textContent || ''))
  const boxes = [...actions, ...fallback].filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect())
  const board = document.querySelector('[data-lesson-board] cg-container, [data-lesson-board] .cg-wrap')?.getBoundingClientRect()
  const sheet = document.querySelector('[data-lesson-sheet] > section')?.getBoundingClientRect()
  return {
    scrollHeight: doc.scrollHeight,
    innerHeight: window.innerHeight,
    actionsFound: boxes.length,
    actionsInView: boxes.length > 0 && boxes.every((r) => r.top >= 0 && r.bottom <= window.innerHeight + 0.5),
    actionsBottom: boxes.length ? Math.round(Math.max(...boxes.map((r) => r.bottom))) : null,
    board: board ? Math.round(board.width) : null,
    gap: board && sheet ? Math.round(sheet.left - board.right) : null,
  }
}

async function signIn(browser, guest) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(`${BASE}/login`, { timeout: 120000 })
  if (guest) {
    await Promise.all([
      page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }),
      page.getByRole('button', { name: 'Entrar como visitante' }).click(),
    ])
  } else {
    await page.fill('input[name=email]', 'aluno@chess.dev')
    await page.fill('input[name=password]', 'aluno123')
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }), page.click('button[type=submit]')])
  }
  const state = await ctx.storageState()
  await ctx.close()
  return state
}

;(async () => {
  const browser = await chromium.launch()
  const users = [['visitante', await signIn(browser, true)], ['logado', await signIn(browser, false)]]
  const rows = []
  for (const [user, state] of users) {
    for (const [w, h] of [...DESKTOP, PHONE]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, storageState: state, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      await page.goto(`${BASE}/lessons/${LESSON}`, { timeout: 120000, waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
      await page.getByRole('button', { name: /Próximo lance/ }).first().waitFor({ timeout: 60000 })
      // "lance 2 de N", as in the owner's print.
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(250)
      }
      await page.waitForTimeout(600)
      const size = `${w}x${h}`
      rows.push({ user, size, mode: 'linha', ...(await page.evaluate(measure)) })
      if (OUT && user === 'visitante' && SHOTS.has(size)) await page.screenshot({ path: `${OUT}/${TAG}-linha-${size}.png` })

      await page.getByRole('button', { name: /ir para a prática/ }).click()
      await page.waitForTimeout(1200)
      rows.push({ user, size, mode: 'pratica', ...(await page.evaluate(measure)) })
      if (OUT && user === 'logado' && SHOTS.has(size)) await page.screenshot({ path: `${OUT}/${TAG}-pratica-${size}.png` })

      // Every move of the line, to the end: a long comment must not push the page past the screen.
      await page.reload({ waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
      await page.getByRole('button', { name: /Próximo lance/ }).first().waitFor({ timeout: 60000 })
      let worst = null
      for (let i = 0; i < 60; i++) {
        const m = await page.evaluate(measure)
        if (!worst || m.scrollHeight > worst.scrollHeight || (worst.actionsInView && !m.actionsInView)) worst = { ...m, move: i }
        if (!(await page.getByRole('button', { name: /Próximo lance/ }).first().isVisible())) break
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(200)
      }
      rows.push({ user, size, mode: `linha, pior lance (${worst.move})`, ...worst, move: undefined })
      await ctx.close()
    }
  }
  await browser.close()

  let failures = 0
  for (const r of rows) {
    const desktop = !r.size.startsWith('390')
    r.fits = r.scrollHeight <= r.innerHeight
    r.ok = desktop ? r.fits && r.actionsInView : r.actionsInView
    if (!r.ok) failures++
  }
  console.table(rows)
  if (process.env.JSON) require('fs').writeFileSync(process.env.JSON, JSON.stringify(rows, null, 2))
  process.exit(failures === 0 ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
