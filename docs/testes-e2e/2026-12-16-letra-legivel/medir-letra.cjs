// Audits the owner's rule "no readable text under 16 px" on the real pages, in a headless browser:
// every visible element with its own text whose computed font-size is under 16 px, and every text
// whose contrast against the paper or wood behind it is under 4.5:1 (WCAG AA, normal text).
// Exceptions: board coordinates (cg-board coords), badge counters (digits only, 13 px or more) and
// thumbnails of a whole card ([data-thumbnail], a picture of the card, not text to read).
// Usage: BASE=http://localhost:3292 OUT=<folder for prints> COURSE=<slug> LESSON=<id> node medir-letra.cjs
// (needs `playwright` resolvable, e.g. NODE_PATH=<folder>/node_modules). Exit 1 if anything is small.
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3292'
const OUT = process.env.OUT || ''
const COURSE = process.env.COURSE || 'abertura-do-bispo'
const LESSON = process.env.LESSON || ''
const WIDTHS = (process.env.WIDTHS || '390,1280').split(',').map(Number)

const PUBLIC = [['landing', '/'], ['login', '/login']]
const SIGNED = [['painel', '/painel'], ['openings', '/openings'], ['curso', `/openings/${COURSE}`], ['treino', '/treino'], ['perfil', '/profile']]
if (LESSON) SIGNED.push(['licao', `/lessons/${LESSON}`])

const audit = () => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  // Any CSS colour (oklch, color-mix…) to [r, g, b, a] through the canvas.
  const rgba = (c) => {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = '#000'
    ctx.fillStyle = c
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const blend = (top, under) => {
    const a = top[3]
    return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1)
  }
  // The colours behind an element: stack the backgrounds up to the first opaque one. Wood is a
  // gradient over a transparent colour, so the opaque stops of the first gradient met are the
  // candidates; the worst of them counts.
  const backdrops = (el) => {
    const layers = []
    let texture = false
    let stops = null
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n)
      const c = rgba(s.backgroundColor)
      if (c[3] >= 1) { layers.push(c); break }
      if (/gradient/.test(s.backgroundImage)) {
        const found = (s.backgroundImage.match(/(rgba?|oklch|oklab|color|hsla?)\([^()]*\)|#[0-9a-f]{3,8}/gi) || []).map(rgba).filter((x) => x[3] >= 0.9)
        if (found.length) { texture = true; stops = found; if (c[3] > 0) layers.push(c); break }
      }
      if (c[3] > 0) layers.push(c)
    }
    const bases = stops || [[255, 255, 255, 1]]
    return {
      bgs: bases.map((base) => { let bg = base; for (const l of layers.slice().reverse()) bg = blend(l, bg); return bg }),
      texture,
    }
  }
  const rows = []
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('cg-board, coords, svg, script, style, noscript, template, [data-thumbnail]')) continue
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()
    if (!own) continue
    const s = getComputedStyle(el)
    if (s.visibility !== 'visible' || Number(s.opacity) === 0) continue
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) continue
    // Screen-reader-only text (clipped to a pixel) is not seen.
    if (s.position === 'absolute' && r.width <= 2) continue
    if (el.closest('.sr-only, [hidden]')) continue
    let hidden = false
    for (let n = el; n; n = n.parentElement) { const ps = getComputedStyle(n); if (ps.display === 'none' || Number(ps.opacity) === 0) { hidden = true; break } }
    if (hidden) continue
    const size = parseFloat(s.fontSize)
    const counter = /^[\d+]+$/.test(own) && own.length <= 3
    const small = counter ? size < 13 : size < 16
    const { bgs, texture } = backdrops(el)
    const contrast = Math.min(...bgs.map((bg) => {
      const fg = blend(rgba(s.color), bg)
      const L1 = lum(fg), L2 = lum(bg)
      return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
    }))
    const lowContrast = contrast < 4.5
    if (!small && !lowContrast) continue
    const cls = (el.getAttribute('class') || '').split(/\s+/).filter((c) => /text-|smallcaps|font-|nb-|stamp|badge|label|tp-|lang/.test(c)).slice(0, 4).join(' ')
    rows.push({ tag: el.tagName.toLowerCase(), cls, text: own.slice(0, 40), px: Math.round(size * 10) / 10, weight: s.fontWeight, contrast: Math.round(contrast * 10) / 10, texture, small, lowContrast })
  }
  return rows
}

;(async () => {
  const browser = await chromium.launch()
  const loginCtx = await browser.newContext()
  const login = await loginCtx.newPage()
  await login.goto(`${BASE}/login`, { timeout: 90000 })
  await login.fill('input[name=email]', 'admin@chess.dev')
  await login.fill('input[name=password]', 'admin123')
  await Promise.all([login.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 90000 }), login.click('button[type=submit]')])
  const signedState = await loginCtx.storageState()
  await loginCtx.close()

  const report = []
  let smallCount = 0
  for (const w of WIDTHS) {
    for (const [pages, state] of [[PUBLIC, undefined], [SIGNED, signedState]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 800 }, storageState: state, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      for (const [name, path] of pages) {
        await page.goto(`${BASE}${path}`, { timeout: 120000, waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('load'))
        await page.waitForTimeout(800)
        const rows = await page.evaluate(audit)
        const small = rows.filter((r) => r.small)
        smallCount += small.length
        report.push({ page: name, width: w, small: small.length, lowContrast: rows.filter((r) => r.lowContrast).length, rows })
        if (OUT) await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: false })
      }
      await ctx.close()
    }
  }
  await browser.close()
  console.table(report.map(({ rows, ...r }) => r))
  for (const r of report) {
    if (!r.rows.length) continue
    console.log(`\n== ${r.page} @${r.width}`)
    for (const row of r.rows) console.log(`${row.small ? 'PEQUENO' : '       '} ${row.lowContrast ? 'CONTRASTE' : '         '} ${row.px}px ${row.contrast}:1${row.texture ? ' madeira' : ''} <${row.tag}> "${row.text}" [${row.cls}]`)
  }
  if (process.env.JSON) require('fs').writeFileSync(process.env.JSON, JSON.stringify(report, null, 2))
  process.exit(smallCount === 0 ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
