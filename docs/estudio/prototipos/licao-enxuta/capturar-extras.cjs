// Two extra prints of the lean lesson: "Ver mais" open beside the board (logged in, 1280x720),
// and the landing's hero lesson, which reuses the same page (visitor, 1280x720 and 390x844).
// Usage: BASE=http://localhost:3790 LESSON=<id> OUT=<folder> node capturar-extras.cjs
const { chromium } = require('playwright')
const { BASE = 'http://localhost:3790', LESSON, OUT = '.' } = process.env

;(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(`${BASE}/login`)
  await page.fill('input[name=email]', 'aluno@chess.dev')
  await page.fill('input[name=password]', 'aluno123')
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login')), page.click('button[type=submit]')])
  await page.goto(`${BASE}/lessons/${LESSON}`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Próximo lance/ }).first().waitFor()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await page.getByText('Ver mais').first().click()
  await page.waitForTimeout(2500)
  const open = await page.evaluate(() => {
    const more = document.querySelector('[data-lesson-more]')
    const actions = document.querySelector('[data-lesson-actions]').getBoundingClientRect()
    return {
      open: more.open,
      text: more.innerText,
      scrollHeight: document.scrollingElement.scrollHeight,
      innerHeight: window.innerHeight,
      actionsInView: actions.bottom <= window.innerHeight,
    }
  })
  console.log(JSON.stringify(open, null, 2))
  await page.screenshot({ path: `${OUT}/depois-ver-mais-logado-1280x720.png` })
  await ctx.close()

  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' })
    const p = await c.newPage()
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    const hero = p.locator('#hero-licao')
    await hero.scrollIntoViewIfNeeded()
    await p.waitForTimeout(800)
    const text = await hero.innerText()
    console.log(`hero ${w}x${h}:`, JSON.stringify(text.slice(0, 400)))
    await hero.screenshot({ path: `${OUT}/depois-hero-visitante-${w}x${h}.png` })
    await c.close()
  }
  await browser.close()
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
