// Checks the landing whose first screen is the real lesson (17/12/2026) in a headless browser.
// Computers (1280x720, 1366x768, 1920x1080): the lesson ends inside the first screen with its
// actions in view, and the beginner's way in ("Nunca jogou xadrez? Comece do zero") is in it too.
// Phone (390x844): the board takes the width, nothing overflows sideways, and after each of the
// visitor's moves (1.e4, 2.Bc4, 3.d3) the comment starts on screen and no action bar covers it. On every size the board must answer each move. Prints: the first
// screen and the shelf just under it, in the light and the dark theme (the `theme` cookie). Also
// reads the page's title, description and og tags.
// Usage: BASE=http://localhost:3590 OUT=<folder> node medir-landing.cjs   (needs `playwright`)
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3590'
const OUT = process.env.OUT || '.'
const SIZES = [
  ['1280x720', 1280, 720],
  ['1366x768', 1366, 768],
  ['1920x1080', 1920, 1080],
  ['390x844', 390, 844],
]
// The visitor's moves and the reply that must follow (as the line prints it, in PT notation).
const LINE = [
  ['e2', 'e4', /e5/],
  ['f1', 'c4', /f6/],
  ['d2', 'd3', /d3/],
]

async function square(page, sq) {
  const box = await page.locator('#hero-licao cg-board').boundingBox()
  const size = box.width / 8
  return { x: box.x + (sq.charCodeAt(0) - 97 + 0.5) * size, y: box.y + (8 - Number(sq[1]) + 0.5) * size }
}

// Where the comment's first line and the action bar are, on screen.
const commentPlace = () => {
  const live = [...document.querySelectorAll('#hero-licao [aria-live="polite"]')].find((el) => el.getClientRects().length)
  const words = live ? [...live.querySelectorAll('p')].filter((p) => !p.className.includes('nb-ink')) : []
  const first = words[0]?.getBoundingClientRect()
  const bars = [...document.querySelectorAll('#hero-licao [data-lesson-actions]')].filter((el) => el.getClientRects().length)
  const barTop = bars.length ? Math.min(...bars.map((el) => el.getBoundingClientRect().top)) : innerHeight
  const lineHeight = words[0] ? parseFloat(getComputedStyle(words[0]).lineHeight) || 26 : 26
  const last = words[words.length - 1]?.getBoundingClientRect()
  // Covered: the bar sits on the screen over some line of the comment.
  const covered = Boolean(last) && barTop < innerHeight && barTop < last.bottom - 0.5 && barTop + 1 > (first?.top ?? 0) - 60
  return {
    commentTop: first ? Math.round(first.top) : null,
    commentBottom: last ? Math.round(last.bottom) : null,
    barTop: Math.round(barTop),
    visible: Boolean(first) && first.top >= 0 && first.top + lineHeight <= Math.min(barTop, innerHeight) + 0.5 && !covered,
  }
}

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  for (const theme of ['light', 'dark'])
  for (const [size, width, height] of SIZES) {
    const name = `${size}-${theme === 'light' ? 'claro' : 'escuro'}`
    // The theme the visitor chose, as the site keeps it: the `theme` cookie (PR #156).
    const context = await browser.newContext({ viewport: { width, height } })
    await context.addCookies([{ name: 'theme', value: theme, url: BASE }])
    const page = await context.newPage()
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 })
    await page.waitForSelector('#hero-licao [data-lesson-actions]', { timeout: 90000 })
    await page.waitForTimeout(500)
    const fold = await page.evaluate(() => {
      const hero = document.getElementById('hero-licao').getBoundingClientRect()
      const actions = [...document.querySelectorAll('#hero-licao [data-lesson-actions]')].filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect())
      const beginner = [...document.querySelectorAll('section[aria-labelledby="titulo"] button')].find((b) => b.getClientRects().length && /zero/i.test(b.textContent))
      const b = beginner?.getBoundingClientRect()
      const meta = (sel) => document.querySelector(sel)?.getAttribute('content') ?? null
      return {
        heroBottom: Math.round(hero.bottom),
        actionsBottom: actions.length ? Math.round(Math.max(...actions.map((r) => r.bottom))) : null,
        board: Math.round(document.querySelector('#hero-licao cg-board').getBoundingClientRect().width),
        beginner: beginner ? beginner.textContent.trim() : null,
        beginnerInFold: Boolean(b) && b.top >= 0 && b.bottom <= innerHeight,
        scrollWidth: document.scrollingElement.scrollWidth,
        seo: {
          title: document.title,
          description: meta('meta[name="description"]'),
          ogTitle: meta('meta[property="og:title"]'),
          ogDescription: meta('meta[property="og:description"]'),
          ogImage: meta('meta[property="og:image"]'),
          robots: meta('meta[name="robots"]'),
        },
      }
    })
    const problems = []
    const phone = width < 640
    if (!fold.beginnerInFold) problems.push('o "Comece do zero" não está na primeira dobra')
    if (!phone) {
      if (fold.heroBottom > height) problems.push(`a lição passa da dobra (${fold.heroBottom} > ${height})`)
      if (!fold.actionsBottom || fold.actionsBottom > height) problems.push(`botões da lição fora da tela (${fold.actionsBottom})`)
    } else {
      if (fold.board < width - 48) problems.push(`o tabuleiro não ocupa a largura (${fold.board}px)`)
      if (fold.scrollWidth > width) problems.push(`a página rola de lado (${fold.scrollWidth}px)`)
    }

    const moves = []
    for (const [index, [from, to, reply]] of LINE.entries()) {
      const a = await square(page, from)
      const b = await square(page, to)
      await page.mouse.click(a.x, a.y)
      await page.mouse.click(b.x, b.y)
      let answered = true
      try {
        await page.waitForFunction((source) => new RegExp(source).test(document.querySelector('#hero-licao [aria-current="step"]')?.textContent || ''), reply.source, { timeout: 8000 })
      } catch {
        answered = false
      }
      await page.waitForTimeout(700)
      const place = await page.evaluate(commentPlace)
      moves.push({ move: `${from}${to}`, answered, ...place })
      if (!answered) problems.push(`sem resposta depois de ${from}${to}`)
      if (phone && !place.visible) problems.push(`comentário escondido depois de ${from}${to} (topo ${place.commentTop}, barra ${place.barTop})`)
      if (index === 0) await page.screenshot({ path: `${OUT}/dobra-${name}.png` })
    }

    await page.evaluate(() => document.getElementById('estante')?.scrollIntoView({ block: 'start' }))
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${OUT}/estante-${name}.png` })

    if (problems.length) failed++
    console.log(`${name}: ${problems.length ? 'FALHOU ' + problems.join(' | ') : 'ok'}`)
    console.log('  ' + JSON.stringify({ ...fold, seo: undefined }))
    console.log('  ' + JSON.stringify(moves))
    if (size === '1280x720') console.log('  SEO ' + JSON.stringify(fold.seo))
    await context.close()
  }
  await browser.close()
  process.exit(failed ? 1 : 0)
})()
