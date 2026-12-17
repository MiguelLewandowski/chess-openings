// Proof of the theme switcher: prints light/dark chosen by hand (system emulated on the OPPOSITE
// side, so only the choice can explain the colours), the no-flash reload and the switch in the UI.
// Usage: BASE=http://localhost:3290 OUT=<folder> LESSON=<lessonId> node prova-tema.cjs
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3290'
const OUT = process.env.OUT || '.'
const LESSON = process.env.LESSON
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASSOU' : 'FALHOU'} ${name} ${detail}`) }

const look = () => {
  const html = document.documentElement
  return { attr: html.getAttribute('data-theme'), bg: getComputedStyle(document.body).backgroundColor, scheme: getComputedStyle(html).colorScheme }
}
const isDarkBg = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return (r + g + b) / 3 < 100 }

;(async () => {
  const browser = await chromium.launch()
  const loginCtx = await browser.newContext()
  const login = await loginCtx.newPage()
  await login.goto(`${BASE}/login`, { timeout: 300000 })
  await login.waitForTimeout(8000) // dev server: let the form hydrate before typing
  await login.fill('input[name=email]', 'aluno@chess.dev')
  await login.fill('input[name=password]', 'aluno123')
  await Promise.all([login.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 300000 }), login.click('button[type=submit]')])
  const storageState = await loginCtx.storageState()
  await loginCtx.close()

  const pages = [
    ['painel', '/painel', true],
    ['licao', `/lessons/${LESSON}`, true],
    ['landing', '/', false],
    ['login', '/login', false],
  ]
  if (!process.env.SKIP_SHOTS) for (const theme of ['light', 'dark']) {
    const system = theme === 'light' ? 'dark' : 'light'
    for (const [w, h] of [[1280, 720], [390, 844]]) {
      for (const [name, path, signed] of pages) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: system, ...(signed ? { storageState } : {}) })
        await ctx.addCookies([{ name: 'theme', value: theme, url: BASE }])
        const page = await ctx.newPage()
        await page.goto(`${BASE}${path}`, { timeout: 300000, waitUntil: 'networkidle' })
        if (name === 'landing') {
          await page.locator('#estante').scrollIntoViewIfNeeded()
          await page.waitForTimeout(600)
        } else await page.waitForTimeout(400)
        const l = await page.evaluate(look)
        check(`${theme} ${w}x${h} ${name} (sistema ${system})`, l.attr === theme && isDarkBg(l.bg) === (theme === 'dark') && l.scheme === theme, JSON.stringify(l))
        await page.screenshot({ path: `${OUT}/${w}x${h}-${theme}-${name}.png` })
        await ctx.close()
      }
    }
  }

  // No flash: cookie dark, system light. The first HTML already carries the attribute, and the
  // body is dark the moment the document is parsed (CSS blocks the first paint).
  {
    const ctx = await browser.newContext({ colorScheme: 'light' })
    await ctx.addCookies([{ name: 'theme', value: 'dark', url: BASE }])
    const raw = await (await ctx.request.get(`${BASE}/login`)).text()
    const tag = /<html[^>]*>/.exec(raw)?.[0] ?? ''
    check('HTML do servidor ja vem com data-theme="dark"', /data-theme="dark"/.test(tag), tag.slice(0, 160))
    const page = await ctx.newPage()
    await page.addInitScript(() => {
      // Runs before the document exists; read it as soon as it is parsed, before the app's JS.
      document.addEventListener('DOMContentLoaded', () => {
        window.__first = { attr: document.documentElement.getAttribute('data-theme'), bg: getComputedStyle(document.body).backgroundColor }
      })
    })
    await page.goto(`${BASE}/login`, { waitUntil: 'load', timeout: 300000 })
    await page.reload({ waitUntil: 'load', timeout: 300000 })
    const first = await page.evaluate(() => window.__first)
    check('recarregar com cookie dark e sistema light: escuro desde o inicio', first.attr === 'dark' && isDarkBg(first.bg), JSON.stringify(first))
    await ctx.close()
  }

  // System is the default: no cookie, the device decides, and the select shows "Sistema".
  for (const system of ['light', 'dark']) {
    const ctx = await browser.newContext({ colorScheme: system })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/login`, { waitUntil: 'load', timeout: 300000 })
    const l = await page.evaluate(look)
    const value = await page.locator('select[aria-label="Tema"]').first().inputValue()
    check(`sem cookie segue o sistema ${system}`, l.attr === null && isDarkBg(l.bg) === (system === 'dark') && value === 'system', JSON.stringify({ ...l, value }))
    await ctx.close()
  }

  // Switching in the sidebar: dark without a reload, cookie saved, reload keeps it, back to system.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: 'light', storageState })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/painel`, { waitUntil: 'load', timeout: 300000 })
    const select = page.locator('#app-sidebar select[aria-label="Tema"]')
    await select.selectOption('dark')
    await page.waitForTimeout(300)
    let l = await page.evaluate(look)
    const cookie = (await ctx.cookies()).find((c) => c.name === 'theme')?.value
    check('trocar para Escuro na barra lateral muda na hora e grava o cookie', l.attr === 'dark' && isDarkBg(l.bg) && cookie === 'dark', JSON.stringify({ ...l, cookie }))
    await page.reload({ waitUntil: 'load', timeout: 300000 })
    l = await page.evaluate(look)
    check('depois de recarregar continua escuro', l.attr === 'dark' && isDarkBg(l.bg), JSON.stringify(l))
    await page.locator('#app-sidebar select[aria-label="Tema"]').selectOption('system')
    await page.waitForTimeout(300)
    l = await page.evaluate(look)
    check('voltar para Sistema tira o atributo e segue o sistema (claro)', l.attr === null && !isDarkBg(l.bg), JSON.stringify(l))
    await ctx.close()
  }

  await browser.close()
  const failed = results.filter((r) => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} passaram`)
  process.exit(failed ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
