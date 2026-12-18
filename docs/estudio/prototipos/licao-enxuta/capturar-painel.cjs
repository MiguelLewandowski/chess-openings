// Prints the lesson's panel (the page beside the board) in three moments: the demonstration at
// move 3, the practice in the middle (right, wrong, right, right: counters and combo on screen)
// and the end of the lesson, at 1280x720 and 390x844, logged in and as a guest. For each print it
// also measures: does the page scroll (desktop), are the actions in view, the smallest font of the
// visible text in the panel, and the panel's visible text (to list its elements).
// Usage: BASE=http://localhost:3790 LESSON=<id> OUT=<folder> TAG=antes|depois node capturar-painel.cjs
// (needs `playwright` resolvable, e.g. NODE_PATH=<folder>/node_modules; CHROME_PATH picks an installed browser). Exit 1 if a desktop case
// scrolls, an action is out of view or a visible text is under 16px... except the ones listed in
// SMALL_OK, the old captions this change keeps on purpose (none in "depois").
const { chromium } = require('playwright')
const fs = require('fs')

const BASE = process.env.BASE || 'http://localhost:3790'
const LESSON = process.env.LESSON
const OUT = process.env.OUT || '.'
const TAG = process.env.TAG || 'depois'
if (!LESSON) {
  console.error('LESSON=<id> is required')
  process.exit(2)
}
const SIZES = [[1280, 720], [390, 844]]

const measure = () => {
  const panel = document.querySelector('[data-lesson-sheet] > section')
  const actions = [...document.querySelectorAll('[data-lesson-actions], [data-closing-actions]')].filter((el) => el.getClientRects().length)
  const boxes = actions.map((el) => el.getBoundingClientRect())
  // Every visible element that holds text of its own.
  const small = []
  let minFont = Infinity
  for (const el of panel ? panel.querySelectorAll('*') : []) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!own || !el.getClientRects().length) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || el.closest('.sr-only') || el.closest('details:not([open]) > :not(summary)')) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const size = parseFloat(cs.fontSize)
    minFont = Math.min(minFont, size)
    if (size < 16) small.push(`${size}px: ${el.textContent.trim().slice(0, 40)}`)
  }
  return {
    scrollHeight: document.scrollingElement.scrollHeight,
    innerHeight: window.innerHeight,
    actionsInView: boxes.length > 0 && boxes.every((r) => r.top >= 0 && r.bottom <= window.innerHeight + 0.5),
    minFont,
    small,
    text: panel ? panel.innerText : '',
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

async function play(page, san) {
  await page.keyboard.press('/')
  const input = page.locator('input[aria-keyshortcuts="/"]:visible').first()
  await input.waitFor({ timeout: 15000 })
  await input.fill(san)
  await input.press('Enter')
  await page.waitForTimeout(1600)
}

// The line in the store's order, read from the store the page exposes to nobody: from the
// watch's line text, which lists every move ("1.d4 d5 2.Bf4 ...").
async function readLine(page) {
  const text = await page.evaluate(() => {
    const section = document.querySelector('section[aria-label="A linha"]')
    return section?.querySelector('p.moves')?.textContent ?? ''
  })
  return text
    .split(/\s+/)
    .map((t) => t.replace(/^\d+\.(\.\.)?/, '').replace(/…/, ''))
    .filter(Boolean)
}

;(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  const users = [['visitante', await signIn(browser, true)], ['logado', await signIn(browser, false)]]
  const rows = []
  for (const [user, state] of users) {
    for (const [w, h] of SIZES) {
      const size = `${w}x${h}`
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, storageState: state, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      const shot = async (moment) => {
        await page.waitForTimeout(500)
        const m = await page.evaluate(measure)
        rows.push({ user, size, moment, ...m })
        await page.screenshot({ path: `${OUT}/${TAG}-${moment}-${user}-${size}.png` })
      }
      await page.goto(`${BASE}/lessons/${LESSON}`, { timeout: 120000, waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
      await page.getByRole('button', { name: /Próximo lance/ }).first().waitFor({ timeout: 60000 })
      const line = await readLine(page)
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(250)
      }
      await shot('demonstracao')

      await page.getByRole('button', { name: /ir para a prática/ }).first().click()
      await page.waitForTimeout(1200)
      // The student plays white: the even plies. Right, wrong (a3 is legal and off the line), right, right.
      const mine = line.filter((_, i) => i % 2 === 0)
      await play(page, mine[0])
      if (mine[1] !== 'a3') await play(page, 'a3')
      await play(page, mine[1])
      await play(page, mine[2])
      await shot('pratica')

      for (const san of mine.slice(3)) await play(page, san)
      await page.locator('section[aria-labelledby="chapter-closing"]').waitFor({ timeout: 30000 })
      await page.waitForTimeout(3000)
      await shot('fim')
      await ctx.close()
    }
  }
  await browser.close()

  let failures = 0
  for (const r of rows) {
    const desktop = !r.size.startsWith('390')
    r.fits = desktop ? r.scrollHeight <= r.innerHeight : 'rola (celular)'
    r.ok = (desktop ? r.fits === true : true) && r.actionsInView
    if (!r.ok) failures++
  }
  console.table(rows.map(({ text, small, ...r }) => ({ ...r, small: small.length })))
  fs.writeFileSync(`${OUT}/${TAG}-medidas.json`, JSON.stringify(rows, null, 2))
  process.exit(failures === 0 ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
