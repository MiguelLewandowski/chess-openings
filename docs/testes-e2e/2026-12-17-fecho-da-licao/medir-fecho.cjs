// Checks the end card of a practice (17/12/2026) in a headless browser: with the longest real
// closing words (the "Armadilha: 6...Dd6?" card of the London System, 245 characters) and the
// first run of a new visitor (XP, goal ring and an achievement on the card), the "next" button
// sits inside the window and is not hidden by the card's own scrolling area, at 1280x720 and
// 1366x768. At 390x844 the page scrolls under the board by design: it reports how far down the
// button is. Plays the card from the keyboard field ("/", the move, Enter).
// Usage: BASE=http://localhost:3290 LESSON=<lesson id> EXERCISE=<card id> MOVES="De2,Bg3"
//        OUT=<folder for prints> TAG=antes|depois node medir-fecho.cjs
// (needs `playwright` resolvable, e.g. NODE_PATH=<folder>/node_modules; CHROME_PATH picks an installed
// browser when its version is not the one playwright expects). Exit 1 if a desktop case fails.
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3290'
const { LESSON, EXERCISE } = process.env
const MOVES = (process.env.MOVES || 'De2,Bg3').split(',')
const OUT = process.env.OUT || ''
const TAG = process.env.TAG || 'depois'
if (!LESSON || !EXERCISE) {
  console.error('LESSON=<id> EXERCISE=<id> are required')
  process.exit(2)
}
const SIZES = [[1280, 720], [1366, 768], [390, 844]]
const SHOTS = new Set(['1280x720', '390x844'])

const measure = () => {
  const section = document.querySelector('section[aria-labelledby="chapter-closing"]')
  if (!section) return { found: false }
  // The foot marks it; before it existed, it was the last full-width link (the visitor's notice
  // above it has one of its own, "Criar conta").
  const next = section.querySelector('[data-closing-actions] a[href]') || [...section.querySelectorAll('a[href]')].filter((a) => a.className.includes('w-full')).pop()
  const box = next.getBoundingClientRect()
  // The nearest ancestor that scrolls clips the button even when it is inside the window.
  let clip = null
  for (let el = next.parentElement; el && el !== document.body; el = el.parentElement) {
    const o = getComputedStyle(el).overflowY
    if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight) {
      clip = el.getBoundingClientRect()
      break
    }
  }
  const words = section.querySelector('[data-closing-words]') || section.querySelector('.mt-4 > p')?.parentElement
  const more = [...section.querySelectorAll('button')].find((b) => /Ver mais|Ver menos/.test(b.textContent || ''))
  return {
    found: true,
    next: (next.textContent || '').trim(),
    words: words ? (words.textContent || '').length : 0,
    wordsHeight: words ? Math.round(words.getBoundingClientRect().height) : null,
    readMore: more ? more.textContent.trim() : '-',
    achievement: /Conquista/i.test(section.textContent || ''),
    nextTop: Math.round(box.top),
    nextBottom: Math.round(box.bottom),
    innerHeight: window.innerHeight,
    scrollHeight: document.scrollingElement.scrollHeight,
    clippedBy: clip ? Math.round(clip.bottom) : null,
    inView: box.top >= 0 && box.bottom <= window.innerHeight + 0.5 && (!clip || box.bottom <= clip.bottom + 0.5),
  }
}

async function play(page, san) {
  await page.keyboard.press('/')
  const input = page.locator('input[aria-keyshortcuts="/"]:visible').first()
  await input.waitFor({ timeout: 15000 })
  await input.fill(san)
  await input.press('Enter')
}

;(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  const rows = []
  for (const [w, h] of SIZES) {
    const size = `${w}x${h}`
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/login`, { timeout: 120000 })
    await Promise.all([
      page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }),
      page.getByRole('button', { name: 'Entrar como visitante' }).click(),
    ])
    await page.goto(`${BASE}/lessons/${LESSON}?exercise=${EXERCISE}`, { timeout: 120000, waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
    await page.waitForTimeout(1500)
    for (const san of MOVES) {
      await play(page, san)
      await page.waitForTimeout(2500)
    }
    await page.locator('section[aria-labelledby="chapter-closing"]').waitFor({ timeout: 30000 })
    // The XP and the achievement arrive when the server has recorded the run.
    await page.waitForTimeout(3000)
    const m = await page.evaluate(measure)
    rows.push({ size, state: 'fechado', ...m })
    if (OUT && SHOTS.has(size)) await page.screenshot({ path: `${OUT}/${TAG}-fecho-${size}.png` })
    const more = page.getByRole('button', { name: 'Ver mais' })
    if (await more.count()) {
      await more.first().click()
      await page.waitForTimeout(400)
      rows.push({ size, state: 'ver mais', ...(await page.evaluate(measure)) })
      if (OUT && size === '1280x720') await page.screenshot({ path: `${OUT}/${TAG}-fecho-aberto-${size}.png` })
    }
    await ctx.close()
  }
  await browser.close()
  let failures = 0
  for (const r of rows) {
    r.ok = r.size.startsWith('390') ? 'n/a (rola)' : r.found && r.inView
    if (r.ok === false) failures++
  }
  console.table(rows)
  process.exit(failures === 0 ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
