// Checks the three first screens that open on the real lesson (?hero=a|b|c) in a headless
// browser: at 1280x720 the lesson (and C's shelf) ends inside the first screen and its actions are
// in view; at 390x844 the board takes the width and nothing overflows sideways. On each size the
// visitor plays 1.e4 on the board and the page must answer with 1...e5 (the guided demonstration).
// Then it takes a print of the first screen.
// Usage: BASE=http://localhost:3590 OUT=<folder> node medir-hero.cjs   (needs `playwright` resolvable)
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3590'
const OUT = process.env.OUT || '.'
const SIZES = [
  ['notebook', 1280, 720],
  ['celular', 390, 844],
]

async function square(page, sq) {
  const box = await page.locator('#hero-licao cg-board').boundingBox()
  const file = sq.charCodeAt(0) - 97
  const rank = Number(sq[1])
  const size = box.width / 8
  return { x: box.x + (file + 0.5) * size, y: box.y + (8 - rank + 0.5) * size }
}

async function move(page, from, to) {
  const a = await square(page, from)
  const b = await square(page, to)
  await page.mouse.click(a.x, a.y)
  await page.mouse.click(b.x, b.y)
}

;(async () => {
  const browser = await chromium.launch()
  let failed = 0
  for (const variant of ['a', 'b', 'c']) {
    for (const [name, width, height] of SIZES) {
      const page = await browser.newPage({ viewport: { width, height } })
      await page.goto(`${BASE}/?hero=${variant}`, { waitUntil: 'load', timeout: 120000 })
      await page.waitForSelector('#hero-licao [data-lesson-actions]', { timeout: 90000 })
      await page.waitForTimeout(600)
      const before = await page.evaluate(() => {
        const hero = document.getElementById('hero-licao').getBoundingClientRect()
        const shelf = document.querySelector('.hero-shelf')?.getBoundingClientRect()
        const actions = [...document.querySelectorAll('#hero-licao [data-lesson-actions]')].filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect())
        const board = document.querySelector('#hero-licao cg-board').getBoundingClientRect()
        const small = [...document.querySelectorAll('main *')]
          // The board's coordinates are chessground's own, as on the lesson page: not counted.
          .filter((el) => el.tagName !== 'COORD' && el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
          .filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && parseFloat(getComputedStyle(el).fontSize) < 16 })
          .map((el) => `${el.tagName.toLowerCase()} ${parseFloat(getComputedStyle(el).fontSize)}px "${el.textContent.trim().slice(0, 30)}"`)
        return {
          heroBottom: Math.round(hero.bottom),
          shelfBottom: shelf && shelf.height ? Math.round(shelf.bottom) : null,
          actionsBottom: actions.length ? Math.round(Math.max(...actions.map((r) => r.bottom))) : null,
          board: Math.round(board.width),
          scrollWidth: document.scrollingElement.scrollWidth,
          small,
        }
      })
      await move(page, 'e2', 'e4')
      let answered = true
      try {
        await page.waitForFunction(() => /e5/.test(document.querySelector('#hero-licao [aria-current="step"]')?.textContent || ''), null, { timeout: 8000 })
      } catch {
        answered = false
      }
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${OUT}/hero-${variant}-${name}.png` })

      const problems = []
      if (!answered) problems.push('o tabuleiro não respondeu 1...e5 a 1.e4')
      if (name === 'notebook') {
        if (before.heroBottom > height) problems.push(`a lição passa da dobra (${before.heroBottom} > ${height})`)
        if (before.shelfBottom && before.shelfBottom > height) problems.push(`a estante passa da dobra (${before.shelfBottom})`)
        if (!before.actionsBottom || before.actionsBottom > height) problems.push(`os botões da lição fora da tela (${before.actionsBottom})`)
      } else {
        if (before.board < width - 48) problems.push(`o tabuleiro não ocupa a largura (${before.board}px)`)
        if (before.scrollWidth > width) problems.push(`a página rola de lado (${before.scrollWidth}px)`)
      }
      if (before.small.length) problems.push(`letra menor que 16px: ${before.small.slice(0, 4).join('; ')}`)
      if (problems.length) failed++
      console.log(`${variant.toUpperCase()} ${name} ${width}x${height}: ${problems.length ? 'FALHOU ' + problems.join(' | ') : 'ok'} ` + JSON.stringify({ ...before, small: before.small.length, answered }))
      await page.close()
    }
  }
  await browser.close()
  process.exit(failed ? 1 : 0)
})()
