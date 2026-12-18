// The landing's lesson one half-move at a time (17/12/2026): White's move with its comment, then
// Black's only on the next "next", each with its own. At 1280x720 it plays 1.e4 on the board and
// steps the rest with "Próximo lance" (one print per half-move: e4, e5, Bc4, Cf6, d3), checks that
// Black never answers by itself, that ← takes back one half-move, then starts the practice and
// prints it. At 390x844 the same first two half-moves, printed.
// Usage: BASE=http://localhost:3590 OUT=<folder> node meio-lance.cjs   (needs `playwright`)
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3590'
const OUT = process.env.OUT || '.'

const current = (page) => page.evaluate(() => document.querySelector('#hero-licao [aria-current="step"]')?.textContent.trim() ?? '')
const words = (page) =>
  page.evaluate(() => {
    const live = [...document.querySelectorAll('#hero-licao [aria-live="polite"]')].find((el) => el.getClientRects().length)
    return live ? [...live.querySelectorAll('p')].map((p) => p.textContent.trim()).join(' / ') : ''
  })
const next = async (page) => {
  await page.locator('#hero-licao [data-lesson-actions] button', { hasText: 'Próximo lance' }).click()
  await page.waitForTimeout(700)
}

async function boardClick(page, from, to) {
  const box = await page.locator('#hero-licao cg-board').boundingBox()
  const at = (sq) => ({ x: box.x + (sq.charCodeAt(0) - 97 + 0.5) * box.width / 8, y: box.y + (8 - Number(sq[1]) + 0.5) * box.width / 8 })
  await page.mouse.click(at(from).x, at(from).y)
  await page.mouse.click(at(to).x, at(to).y)
}

;(async () => {
  const browser = await chromium.launch()
  const problems = []
  const check = (ok, what) => {
    console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${what}`)
    if (!ok) problems.push(what)
  }
  for (const [name, width, height] of [['1280x720', 1280, 720], ['390x844', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } })
    await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 120000 })
    await page.waitForSelector('#hero-licao [data-lesson-actions]', { timeout: 90000 })
    await page.waitForTimeout(500)

    await boardClick(page, 'e2', 'e4')
    await page.waitForTimeout(2500)
    const afterE4 = await current(page)
    check(/^1\.\s*e4$/.test(afterE4), `${name}: depois de 1.e4 no tabuleiro, o lance da vez é e4 e as pretas não responderam sozinhas (${afterE4})`)
    check(/peão do rei/.test(await words(page)), `${name}: comentário de e4 (${await words(page)})`)
    await page.screenshot({ path: `${OUT}/${name}-1-e4.png` })

    // Where "Próximo lance" is on the page, and how much of the board is left in view after it.
    const barBottom = await page.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll('#hero-licao [data-lesson-actions]')].filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect().bottom + scrollY))))
    await next(page)
    check(/e5/.test(await current(page)) && /mesmo espírito/.test(await words(page)), `${name}: "Próximo lance" traz 1...e5 com o comentário dela`)
    if (width < 640) {
      const view = await page.evaluate(() => {
        const board = document.querySelector('#hero-licao cg-board').getBoundingClientRect()
        const live = [...document.querySelectorAll('#hero-licao [aria-live="polite"]')].find((el) => el.getClientRects().length).getBoundingClientRect()
        return { scrollY: Math.round(scrollY), boardShown: Math.round(Math.max(0, Math.min(board.bottom, innerHeight) - Math.max(board.top, 0))), board: Math.round(board.height), commentInView: live.top >= 0 && live.bottom <= innerHeight }
      })
      console.log(`  ${name}: botão termina em ${barBottom}px da página; depois do toque: ${JSON.stringify(view)}`)
      check(view.commentInView && view.boardShown >= view.board * 0.75, `${name}: depois do toque o comentário está à vista e pelo menos 3/4 do tabuleiro também`)
    }
    await page.screenshot({ path: `${OUT}/${name}-2-e5.png` })
    if (name !== '1280x720') {
      await page.close()
      continue
    }

    await next(page)
    check(/Bc4/.test(await current(page)) && /diagonal/.test(await words(page)), `${name}: 2.Bc4 com o comentário`)
    await page.screenshot({ path: `${OUT}/${name}-3-bc4.png` })

    await page.keyboard.press('ArrowLeft')
    await page.waitForTimeout(500)
    check(/e5/.test(await current(page)), `${name}: ← volta meio lance, para 1...e5`)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(500)

    await next(page)
    check(/f6/.test(await current(page)) && /cavalo/.test(await words(page)), `${name}: 2...Cf6 com o comentário`)
    await page.screenshot({ path: `${OUT}/${name}-4-cf6.png` })

    await next(page)
    check(/d3/.test(await current(page)) && /Defendemos/.test(await words(page)), `${name}: 3.d3 com o comentário`)
    await page.screenshot({ path: `${OUT}/${name}-5-d3.png` })

    await page.locator('#hero-licao [data-lesson-actions] button').last().click()
    await page.waitForTimeout(1200)
    await boardClick(page, 'e2', 'e4')
    await page.waitForTimeout(2500)
    const practice = await current(page)
    check(/e5/.test(practice), `${name}: na prática as pretas respondem sozinhas, como na lição real (${practice})`)
    await page.screenshot({ path: `${OUT}/${name}-6-pratica.png` })
    await page.close()
  }
  await browser.close()
  process.exit(problems.length ? 1 : 0)
})()
