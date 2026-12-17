// Measures the sidebar against the owner's rule: no vertical or horizontal scroll from 600 px
// of height, signed in as ADMIN (the longest menu), expanded and collapsed.
// Usage: BASE=http://localhost:3290 OUT=<folder for prints> node medir-sidebar.cjs
// (needs the `playwright` package resolvable, e.g. NODE_PATH=<folder>/node_modules).
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3290'
const OUT = process.env.OUT || ''
const VIEWPORTS = [[1280, 600], [1366, 657], [1440, 760], [1920, 1080]]
const SHOTS = new Set(['1280x600-expandida', '1280x600-recolhida'])

// The aside and every descendant that can scroll (overflow auto/scroll); `hidden` ones are only
// reported, since they clip and never show a scrollbar.
const measure = () => {
  const aside = document.querySelector('#app-drawer') ?? document.querySelector('#app-sidebar')
  const box = (el) => ({ sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth })
  const scrollers = []
  for (const el of aside.querySelectorAll('*')) {
    const s = getComputedStyle(el)
    if (/(auto|scroll)/.test(s.overflowX + s.overflowY)) scrollers.push({ tag: el.tagName, cls: el.className.toString().slice(0, 60), ...box(el) })
  }
  const asideRect = aside.getBoundingClientRect()
  // The last control (Sair) must be inside the aside, not cut off below it.
  const buttons = [...aside.querySelectorAll('button[type=submit]')]
  const last = buttons[buttons.length - 1]?.getBoundingClientRect()
  return { aside: box(aside), overflow: getComputedStyle(aside).overflowY, scrollers, lastBottom: last ? Math.round(last.bottom) : null, asideBottom: Math.round(asideRect.bottom) }
}

;(async () => {
  const browser = await chromium.launch()
  // One sign-in for every run: the login endpoint is rate limited.
  const loginCtx = await browser.newContext()
  const login = await loginCtx.newPage()
  await login.goto(`${BASE}/login`)
  await login.fill('input[name=email]', 'admin@chess.dev')
  await login.fill('input[name=password]', 'admin123')
  await Promise.all([login.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 }), login.click('button[type=submit]')])
  const storageState = await loginCtx.storageState()
  await loginCtx.close()
  const rows = []
  let ok = true
  for (const [w, h] of VIEWPORTS) {
    for (const collapsed of [false, true]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, storageState })
      await ctx.addCookies([{ name: 'sidebar-collapsed', value: collapsed ? '1' : '0', url: BASE }])
      const page = await ctx.newPage()
      await page.goto(`${BASE}/painel`, { timeout: 90000 })
      await page.waitForSelector('#app-sidebar')
      const isCollapsed = await page.$eval('#app-sidebar', (el) => el.getBoundingClientRect().width < 100)
      if (isCollapsed !== collapsed) await page.click('#app-sidebar button[aria-controls=app-sidebar]')
      await page.waitForTimeout(500)
      const m = await page.evaluate(measure)
      const fits = m.aside.sh <= m.aside.ch && m.scrollers.every((s) => s.sh <= s.ch && s.sw <= s.cw) && (m.lastBottom ?? 0) <= m.asideBottom
      const widthOk = m.aside.sw <= m.aside.cw
      ok = ok && fits && widthOk
      const name = `${w}x${h}-${collapsed ? 'recolhida' : 'expandida'}`
      rows.push({ viewport: name, scrollHeight: m.aside.sh, clientHeight: m.aside.ch, scrollWidth: m.aside.sw, clientWidth: m.aside.cw, scrollers: m.scrollers.map((s) => `${s.tag}.${s.cls.split(' ').slice(0, 3).join('.')} ${s.sh}/${s.ch} ${s.sw}/${s.cw}`).join('; '), sairBottom: m.lastBottom, fits, widthOk })
      if (OUT && SHOTS.has(name)) await page.screenshot({ path: `${OUT}/${name}.png` })
      if (OUT && name === '1280x600-expandida') {
        await page.click('#app-sidebar button[popovertarget]')
        await page.waitForTimeout(300)
        const links = await page.$$eval('[popover]:popover-open a', (as) => as.map((a) => { const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), visible: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.width > 0 } }))
        console.log('admin popover links:', JSON.stringify(links))
        ok = ok && links.length === 4 && links.every((l) => l.visible)
        await page.screenshot({ path: `${OUT}/${name}-admin-aberto.png` })
      }
      await ctx.close()
    }
  }
  // Phone drawer: never sideways; down only if it does not fit (a phone lying on its side).
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, storageState })
    const page = await ctx.newPage()
    await page.goto(`${BASE}/painel`, { timeout: 90000 })
    await page.click('button[aria-controls=app-drawer]')
    await page.waitForSelector('#app-drawer')
    await page.waitForTimeout(400)
    const m = await page.evaluate(measure)
    const sideways = m.aside.sw <= m.aside.cw && m.scrollers.every((s) => s.sw <= s.cw)
    ok = ok && sideways
    rows.push({ viewport: `drawer ${w}x${h}`, scrollHeight: m.aside.sh, clientHeight: m.aside.ch, scrollWidth: m.aside.sw, clientWidth: m.aside.cw, scrollers: m.scrollers.map((s) => `${s.tag}.${s.cls.split(' ').slice(0, 3).join('.')} ${s.sh}/${s.ch} ${s.sw}/${s.cw}`).join('; '), sairBottom: m.lastBottom, fits: 'n/a', widthOk: sideways })
    if (OUT && w === 390) await page.screenshot({ path: `${OUT}/drawer-390x844.png` })
    if (w === 390) {
      await page.click('#app-drawer button[popovertarget]')
      await page.waitForTimeout(300)
      const links = await page.$$eval('[popover]:popover-open a', (as) => as.map((a) => { const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), visible: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.width > 0 } }))
      console.log('drawer admin popover links:', JSON.stringify(links))
      ok = ok && links.length === 4 && links.every((l) => l.visible)
      if (OUT) await page.screenshot({ path: `${OUT}/drawer-390x844-admin-aberto.png` })
    }
    await ctx.close()
  }
  console.table(rows)
  await browser.close()
  process.exit(ok ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
