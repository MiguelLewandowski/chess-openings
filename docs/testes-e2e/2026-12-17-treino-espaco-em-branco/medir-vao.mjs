// Mede o maior vão vertical sem nada na metade esquerda do <main> e tira prints de página inteira.
// Uso: node medir-vao.mjs <pasta> <prefixo> [treino,erros,...]  (web em http://localhost:3305; usuários
// aluno@chess.dev com dados e vazio@chess.dev sem dados, senha do seed). Precisa de playwright-core;
// ajuste `exe` para o Chromium headless da sua máquina.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const [, , outDir, prefix] = process.argv
mkdirSync(outDir, { recursive: true })
const BASE = 'http://localhost:3305'
const exe = 'C:/Users/migue/AppData/Local/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser = await chromium.launch({ executablePath: exe })
const users = [['dados', 'aluno@chess.dev'], ['vazio', 'vazio@chess.dev']]
const allRoutes = [['treino', '/treino'], ['erros', '/treino/erros'], ['seguranca', '/treino/seguranca'], ['rapido', '/treino/rapido'], ['jogar', '/treino/jogar'], ['tema', '/treino/jogar?modo=tema&tema=fork']]
const only = process.argv[4]?.split(',')
const routes = only ? allRoutes.filter(([n]) => only.includes(n)) : allRoutes
const sizes = [[1280, 720], [1440, 900], [1920, 1080], [390, 844]]
const report = []
for (const [tag, email] of users) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  await page.goto(BASE + '/login', { waitUntil: 'networkidle', timeout: 90000 })
  await page.fill('input[name=email]', email)
  await page.fill('input[name=password]', 'aluno123')
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 }), page.click('button[type=submit]')])
  for (const [name, path] of routes) {
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 120000 })
      await page.waitForTimeout(800)
      // Largest vertical gap inside <main> with nothing drawn across the full content width.
      const gap = await page.evaluate(() => {
        const main = document.querySelector('main')
        if (!main) return null
        const r = main.getBoundingClientRect()
        const ys = []
        for (const el of main.querySelectorAll('*')) {
          const b = el.getBoundingClientRect()
          if (b.width === 0 || b.height === 0) continue
          if (el.children.length > 0 && !['svg', 'IMG', 'CANVAS', 'BUTTON', 'A', 'P', 'H1', 'H2', 'H3', 'SPAN', 'LI'].includes(el.tagName)) continue
          ys.push([b.top, b.bottom, b.left, b.right])
        }
        // left half emptiness: largest vertical run with no leaf in the left half of main
        const mid = r.left + r.width / 2
        const left = ys.filter(([, , l]) => l < mid).sort((a, b) => a[0] - b[0])
        let maxGap = 0, at = 0, cur = left.length ? left[0][1] : r.top
        for (const [t, b] of left) { if (t - cur > maxGap) { maxGap = t - cur; at = cur }; cur = Math.max(cur, b) }
        return { leftGap: Math.round(maxGap), at: Math.round(at + scrollY), pageH: document.documentElement.scrollHeight }
      })
      report.push({ tag, name, w, h, ...gap })
      await page.screenshot({ path: `${outDir}/${prefix}-${tag}-${name}-${w}.png`, fullPage: true, timeout: 90000 })
    }
  }
  await ctx.close()
}
await browser.close()
writeFileSync(`${outDir}/${prefix}-medidas.json`, JSON.stringify(report, null, 1))
for (const r of report) console.log(r.tag, r.name, r.w, 'vao-esquerda', r.leftGap, 'em y', r.at, 'altura', r.pageH)
