// Prova no navegador: alternativo aceito no meio (Lucena, Td5) e comentários empilhados + fecho.
// Os ids de lição/exercício abaixo vieram do import local (banco descartável); troque pelos do seu banco.
// Uso: BASE=http://localhost:3321 OUT=<pasta> node pratica.cjs
const { chromium } = require('playwright')
const fs = require('fs')

const BASE = process.env.BASE || 'http://localhost:3321'
const OUT = process.env.OUT
const L = {
  lucena: { lesson: 'c0mxrzwq7u00001391f6fa18', ex: 'c0mxrzwq7u00001i91f6fa18', moves: ['d1d5', 'b8c7', 'c7b6', 'b6c6', 'c6b5', 'd4b4'] },
  quadrado: { lesson: 'c0mxrzwq7u00000091f6fa18', ex: 'c0mxrzwq7u00000b91f6fa18', moves: ['b3c4', 'c4d5', 'd5e6', 'e6f7', 'f7g8'] },
  oposicao: { lesson: 'c0mxrzwq7u00000m91f6fa18', ex: 'c0mxrzwq7u00000x91f6fa18', moves: ['e7e8', 'e8d8', 'd8e8'] },
}
const results = []
const log = (o) => { results.push(o); console.log(JSON.stringify(o)) }

async function words(page) {
  return page.evaluate(() => {
    const live = document.querySelector('[data-lesson-text] [aria-live]')
    return live ? [...live.querySelectorAll('p')].map((p) => p.innerText.trim()) : null
  })
}
async function fits(page) {
  return page.evaluate(() => ({ scrollHeight: document.scrollingElement.scrollHeight, innerHeight: window.innerHeight }))
}

async function play(page, coord) {
  const input = page.locator('input[id$="-move"]')
  if (!(await input.isVisible())) await page.getByRole('button', { name: /Jogar pelo teclado/ }).click()
  await input.fill(coord)
  await input.press('Enter')
  await page.waitForTimeout(2600) // o adversário responde sozinho
}

;(async () => {
  const browser = await chromium.launch()
  try {
    for (const [w, h] of [[1280, 720], [390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      await page.goto(`${BASE}/login`, { timeout: 180000 })
      await page.fill('input[name=email]', 'aluno@chess.dev')
      await page.fill('input[name=password]', 'aluno123')
      await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 180000 }), page.click('button[type=submit]')])
      const size = `${w}x${h}`

      for (const [name, l] of Object.entries(L)) {
        await page.goto(`${BASE}/lessons/${l.lesson}?exercise=${l.ex}`, { timeout: 180000 })
        await page.waitForSelector('[data-lesson-text]', { timeout: 180000 })
        await page.waitForTimeout(2500)
        for (let i = 0; i < l.moves.length; i++) {
          await play(page, l.moves[i])
          const last = i === l.moves.length - 1
          const entry = { size, name, move: l.moves[i], ...(await fits(page)) }
          if (last) {
            entry.closing = await page.evaluate(() => {
              const s = document.querySelector('section[aria-labelledby="chapter-closing"]')
              if (!s) return null
              const next = [...s.querySelectorAll('a')].find((a) => /Próxim/i.test(a.textContent))
              const nextBox = next?.getBoundingClientRect()
              return { text: s.innerText.slice(0, 600), nextBottom: nextBox ? Math.round(nextBox.bottom) : null }
            })
          } else {
            entry.words = await words(page)
            entry.counters = await page.evaluate(() => document.querySelector('[data-lesson-text]')?.parentElement?.innerText.match(/\d+ erros?/)?.[0] ?? null)
          }
          log(entry)
          const shot =
            (name === 'lucena' && i === 0) ? 'lucena-td5-aceito' :
            (name === 'quadrado' && i === 1) ? 'quadrado-dois-comentarios' :
            (name === 'oposicao' && i === 1) ? 'oposicao-dois-comentarios' :
            (name === 'oposicao' && last) ? 'oposicao-fecho' :
            (name === 'quadrado' && last) ? 'quadrado-fecho' : null
          if (shot && OUT) await page.screenshot({ path: `${OUT}/${shot}-${size}.png` })
        }
      }
      await ctx.close()
    }
  } finally {
    await browser.close()
    if (OUT) fs.writeFileSync(`${OUT}/../resultado.json`, JSON.stringify(results, null, 1))
  }
})().catch((e) => { console.error(e); process.exit(1) })
