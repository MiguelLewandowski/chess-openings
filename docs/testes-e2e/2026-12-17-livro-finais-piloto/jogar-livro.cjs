// Plays the 3 pilot lessons of the endgame book in a headless browser (demo + practice), with prints.
// Usage: BOOK=<livro.json> OUT=<folder> IDS=id1,id2,id3 CHESS=<path to chess.js> node e2e.cjs
const { chromium } = require('playwright')
const fs = require('fs')
const { Chess } = require(process.env.CHESS)
const BASE = process.env.BASE || 'http://localhost:3313'
const book = JSON.parse(fs.readFileSync(process.env.BOOK, 'utf8'))
const ids = process.env.IDS.split(',')
const OUT = process.env.OUT
const log = []
const note = (s) => { console.log(s); log.push(s) }

async function login(browser) {
  const ctx = await browser.newContext()
  const p = await ctx.newPage()
  await p.goto(BASE + '/login', { timeout: 180000 })
  await p.fill('input[name=email]', 'aluno@chess.dev'); await p.fill('input[name=password]', 'aluno123')
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 180000 }), p.click('button[type=submit]')])
  const s = await ctx.storageState(); await ctx.close(); return s
}
function uciLine(lesson) {
  const c = new Chess(lesson.practice.fen)
  if (lesson.practice.opening) c.move(lesson.practice.opening.san)
  return lesson.practice.steps.map((s) => {
    const m = c.move(s.accept[0]); const uci = m.from + m.to + (m.promotion || '')
    if (s.reply) c.move(s.reply.san)
    return { san: m.san, uci }
  })
}
const sheetText = (p) => p.locator('[data-lesson-sheet]').first().innerText().catch(() => p.innerText('main'))
async function typeMove(p, uci) {
  const input = p.locator('input[placeholder^="Ex.: Cf3"]').first()
  if (!(await input.isVisible().catch(() => false))) await p.getByRole('button', { name: /teclado|Jogar pelo teclado|digitando/i }).first().click().catch(() => p.keyboard.press('/'))
  await input.fill(uci); await input.press('Enter')
  await p.waitForTimeout(2200)
}

;(async () => {
  const browser = await chromium.launch()
  const state = await login(browser)
  let failures = 0
  for (const [i, lesson] of book.lessons.entries()) {
    for (const [w, h] of [[1280, 720], [390, 844]]) {
      const tag = `${i + 1}-${w}`
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, storageState: state, reducedMotion: 'reduce' })
      const p = await ctx.newPage()
      await p.goto(`${BASE}/lessons/${ids[i]}`, { timeout: 180000, waitUntil: 'networkidle' }).catch(() => {})
      await p.getByRole('button', { name: /Próximo lance/ }).first().waitFor({ timeout: 90000 })
      // Demonstration: step to the first commented move, then to the end.
      await p.getByRole('button', { name: /Próximo lance/ }).first().click(); await p.waitForTimeout(700)
      await p.screenshot({ path: `${OUT}/${tag}-demo.png` })
      for (let k = 1; k < lesson.demo.moves.length; k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150) }
      await p.waitForTimeout(600)
      const endDemo = await sheetText(p)
      note(`[${tag}] demo fim contém "${(lesson.demo.moves.at(-1).comment || '').slice(0, 30)}": ${endDemo.includes((lesson.demo.moves.at(-1).comment || '').slice(0, 30))}`)
      const btns = await p.$$eval('button, a', (els) => els.filter((e) => e.getClientRects().length).map((e) => (e.textContent || '').trim()).filter(Boolean))
      const go = btns.find((b) => /pr[aá]tica|praticar|jogar a linha|sua vez/i.test(b))
      note(`[${tag}] botão para a prática: ${go}`)
      await p.getByText(go, { exact: true }).first().click()
      await p.waitForTimeout(2500)
      await p.screenshot({ path: `${OUT}/${tag}-pratica-inicio.png` })
      if (i === 0 && w === 1280) {
        await typeMove(p, 'b3b2')
        const t = await sheetText(p)
        note(`[${tag}] lance errado Kb2 -> ${t.replace(/\s+/g, ' ').slice(0, 220)}`)
        await p.screenshot({ path: `${OUT}/${tag}-pratica-erro.png` })
      }
      for (const [n, mv] of uciLine(lesson).entries()) {
        await typeMove(p, mv.uci)
        const t = (await sheetText(p)).replace(/\s+/g, ' ')
        // After each move the app shows the opponent reply's comment (the next instruction); after the last, the step's own.
        const st = lesson.practice.steps[n]
        const expected = (st.reply ? st.reply.comment : st.comment).slice(0, 25)
        const ok = t.includes(expected) && !/Não é esse lance/.test(t.slice(0, 400))
        if (!ok) failures++
        note(`[${tag}] passo ${n + 1} ${mv.san} (${mv.uci}): texto esperado na tela = ${ok}`)
        if (n === 0) await p.screenshot({ path: `${OUT}/${tag}-pratica-passo1.png` })
      }
      await p.waitForTimeout(2500)
      await p.screenshot({ path: `${OUT}/${tag}-pratica-fim.png`, fullPage: w === 390 })
      note(`[${tag}] fim: ${(await p.innerText('main')).replace(/\s+/g, ' ').slice(0, 260)}`)
      await ctx.close()
    }
  }
  await browser.close()
  fs.writeFileSync(`${OUT}/resultado.txt`, log.join('\n') + `\nfalhas: ${failures}\n`)
  process.exit(failures ? 1 : 0)
})()
