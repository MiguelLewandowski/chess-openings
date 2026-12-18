// Print of /cartoes after today's session (20 reviews) is done while cards are still due.
// Usage: BASE=... USER_ID=<aluno id> IDS=<20 exercise ids, comma separated> OUT=<folder> node print-sessao-feita.cjs
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3690'
;(async () => {
  const browser = await chromium.launch()
  let ok = true
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' })
    await ctx.addCookies([{ name: 'reviewed-today', value: encodeURIComponent(`${process.env.USER_ID}:${process.env.IDS}`), url: BASE }])
    const page = await ctx.newPage()
    await page.goto(`${BASE}/login`)
    await page.fill('input[name=email]', 'aluno@chess.dev')
    await page.fill('input[name=password]', 'aluno123')
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login')), page.click('button[type=submit]')])
    await page.goto(`${BASE}/cartoes`)
    await page.waitForTimeout(800)
    const text = (await page.textContent('main')).replace(/\s+/g, ' ')
    const pass = /Sessão de hoje feita/.test(text) && /\d+ ficam para amanhã/.test(text) && !/Nada vence hoje/.test(text) && !/Revisar agora/.test(text)
    ok = ok && pass
    console.log(`${w}x${h}`, pass, text.match(/Sessão de hoje feita[^.]*?amanhã/)?.[0])
    await page.screenshot({ path: `${process.env.OUT}/sessao-feita-${w}x${h}.png` })
    await ctx.close()
  }
  await browser.close()
  process.exit(ok ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
