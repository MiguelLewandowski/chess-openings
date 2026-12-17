// Plays the landing's lesson to its end as a visitor (the demonstration, then the practice from
// memory) and prints the closing at 1280x720, in Portuguese and in English (the `lang` cookie
// picks the interface language). Reads where "Continuar o curso" leads, whether "Voltar para
// hoje" is there, and the invitation to keep the progress.
// Usage: BASE=http://localhost:3590 OUT=<folder> node fecho.cjs   (needs `playwright`)
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3590'
const OUT = process.env.OUT || '.'
const MOVES = [['e2', 'e4'], ['f1', 'c4'], ['d2', 'd3']]

async function play(page, from, to) {
  const box = await page.locator('#hero-licao cg-board').boundingBox()
  const at = (sq) => ({ x: box.x + (sq.charCodeAt(0) - 97 + 0.5) * box.width / 8, y: box.y + (8 - Number(sq[1]) + 0.5) * box.width / 8 })
  await page.mouse.click(at(from).x, at(from).y)
  await page.mouse.click(at(to).x, at(to).y)
  await page.waitForTimeout(1600)
}

;(async () => {
  const browser = await chromium.launch()
  for (const lang of ['pt', 'en']) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: lang === 'pt' ? 'pt-BR' : 'en-US' })
    await context.addCookies([{ name: 'lang', value: lang, url: BASE }, { name: 'NEXT_LOCALE', value: lang, url: BASE }])
    const page = await context.newPage()
    await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 120000 })
    await page.waitForSelector('#hero-licao [data-lesson-actions]', { timeout: 90000 })
    for (const [from, to] of MOVES) await play(page, from, to)
    await page.locator('#hero-licao [data-lesson-actions] button').last().click()
    await page.waitForTimeout(1200)
    for (const [from, to] of MOVES) await play(page, from, to)
    await page.waitForSelector('#chapter-closing', { timeout: 15000 })
    await page.waitForTimeout(800)
    const info = await page.evaluate(() => {
      const section = document.getElementById('chapter-closing').closest('section')
      const main = section.querySelector('[data-closing-actions] a')
      return {
        lang: document.documentElement.lang,
        verdict: document.getElementById('chapter-closing').textContent.trim(),
        main: main ? { text: main.textContent.trim(), href: main.getAttribute('href') } : null,
        backToToday: Boolean(section.querySelector('a[href="/painel"]')),
        invite: section.querySelector('#guest-save')?.closest('aside')?.textContent.trim() ?? null,
      }
    })
    console.log(JSON.stringify(info))
    await page.screenshot({ path: `${OUT}/fecho-1280x720-${lang}.png` })
    await context.close()
  }
  await browser.close()
})()
