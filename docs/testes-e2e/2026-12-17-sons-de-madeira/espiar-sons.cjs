// Confere no app real que cada tela com tabuleiro dispara o som certo. Escuta o evento
// 'chess-openings:sound-played' que o lib/sound.ts dispara depois de agendar cada som, e conta
// quantos AudioContext a página cria (zero antes do primeiro toque).
// Uso: PW_DIR=<pasta com playwright> BASE=http://localhost:3309 node espiar-sons.cjs
const path = require('path')
const { chromium } = require(path.join(process.env.PW_DIR, 'node_modules', 'playwright'))
const BASE = process.env.BASE || 'http://localhost:3309'
const OUT = process.env.OUT || __dirname
const EXE = process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-win64/chrome-headless-shell.exe'
const LESSONS = {
  roque: 'c0mxrvotc400002l611622cd',
  enPassant: 'c0mxrvotc400002s611622cd',
  promocao: 'c0mxrvotc400002z611622cd',
  xeque: 'c0mxrvotc4000035611622cd',
  londres: 'c0mxrvr0j300000067c09b28',
}
const INIT = `
  window.__sons = []; window.__ctx = 0; window.__gestos = [];
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(o) { super(o); window.__ctx++ } };
  window.addEventListener('chess-openings:sound-played', (e) => window.__sons.push({ som: e.detail, t: performance.now() }));
  window.addEventListener('keydown', () => window.__gestos.push(performance.now()), true);
`
const results = []
const check = (nome, ok, detalhe) => { results.push({ ok, nome, detalhe }); console.log(`${ok ? 'OK  ' : 'FALHA'} ${nome} :: ${detalhe}`) }
const sons = (page) => page.evaluate(() => window.__sons.map((s) => s.som))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function stepThrough(page, presses = 14) {
  await page.mouse.click(5, 300)
  for (let i = 0; i < presses; i++) { await page.keyboard.press('ArrowRight'); await wait(450) }
}

;(async () => {
  const browser = await chromium.launch({ executablePath: EXE })

  // 1. Landing: rolar até a demonstração sem tocar na página não cria contexto de áudio.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await ctx.addInitScript(INIT)
    const page = await ctx.newPage()
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.evaluate(() => document.getElementById('demo')?.scrollIntoView())
    await wait(3000)
    const n = await page.evaluate(() => window.__ctx)
    const s = await sons(page)
    const audioReq = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.(mp3|ogg|wav|webm)(\?|$)/.test(r.name)).length)
    check('Landing sem toque: nenhum AudioContext e nenhum som', n === 0 && s.length === 0, `AudioContext criados=${n}, sons=${s.length}`)
    check('Landing não baixa arquivo de áudio', audioReq === 0, `requisições de áudio=${audioReq}`)
    await ctx.close()
  }

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await ctx.addInitScript(INIT)
  const page = await ctx.newPage()
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' })
  await page.fill('input[name=email]', 'aluno@chess.dev')
  await page.fill('input[name=password]', 'aluno123')
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 }), page.click('button[type=submit]')])

  const latencias = []
  // 2. Tutorial Primeiros passos, demonstração: roque, en passant, promoção, xeque.
  for (const [nome, id, esperado] of [
    ['roque', LESSONS.roque, 'move:castle'],
    ['en passant', LESSONS.enPassant, 'move:capture'],
    ['promoção', LESSONS.promocao, 'move:promote'],
    ['xeque', LESSONS.xeque, 'move:check'],
  ]) {
    await page.goto(BASE + '/lessons/' + id, { waitUntil: 'networkidle' })
    await stepThrough(page)
    latencias.push(...(await page.evaluate(() => window.__sons.map((s) => { const g = window.__gestos.filter((t) => t <= s.t).pop(); return g === undefined ? null : s.t - g }).filter((x) => x !== null))))
    const s = await sons(page)
    check(`Primeiros passos, ${nome} (demonstração)`, s.some((x) => x.startsWith(esperado)), s.join(' '))
    if (nome === 'roque') await page.screenshot({ path: path.join(OUT, 'licao-roque-1280.png') })
  }

  // Latência: do ArrowRight ao som agendado (inclui a resposta automática do adversário, que
  // espera de propósito; por isso a mediana).
  {
    const lat = latencias.sort((a, b) => a - b)
    const med = lat[Math.floor(lat.length / 2)]
    check('Latência tecla -> som agendado (mediana)', med < 100, `${Math.round(med)} ms em ${lat.length} sons; mínimo ${Math.round(lat[0])} ms`)
  }

  // 3. Prática na lição do Londres: lance do aluno, resposta do computador, lance errado.
  {
    await page.goto(BASE + '/lessons/' + LESSONS.londres, { waitUntil: 'networkidle' })
    await page.mouse.click(5, 300)
    await page.getByRole('button', { name: /ir para a prática/i }).click()
    await wait(1200)
    await page.evaluate(() => { window.__sons = [] })
    await page.keyboard.press('/'); await wait(300)
    const input = page.getByPlaceholder(/Cf3, e4, O-O/)
    await input.fill('d4'); await input.press('Enter'); await wait(2500)
    let s = await sons(page)
    check('Lição prática: lance do aluno soa (madeira + nota de acerto)', s.includes('move:move') && s.includes('correct'), s.join(' '))
    check('Lição prática: resposta do computador soa como adversário', s.some((x) => x.endsWith(':opponent')), s.join(' '))
    await page.evaluate(() => { window.__sons = [] })
    await input.fill('h4'); await input.press('Enter'); await wait(1200)
    s = await sons(page)
    check('Lição prática: lance fora da linha dá o som suave de erro', s.includes('wrong') && !s.some((x) => x.startsWith('move:')), s.join(' '))
    await page.screenshot({ path: path.join(OUT, 'pratica-londres-1280.png') })

    // Botão de som desligado: nada toca.
    const toggle = page.getByRole('button', { name: 'Sons do tabuleiro' })
    await toggle.click()
    await page.evaluate(() => { window.__sons = [] })
    await input.fill('h4'); await input.press('Enter'); await wait(800)
    s = await sons(page)
    check('Som desligado pelo botão: silêncio', s.length === 0, `sons=${s.length}, aria-pressed=${await toggle.getAttribute('aria-pressed')}`)
    await toggle.click()
  }

  // 4. Partida contra o computador (/play).
  {
    await page.goto(BASE + '/play', { waitUntil: 'networkidle' })
    await page.mouse.click(5, 300)
    await page.getByRole('button', { name: 'Jogar', exact: true }).click()
    await wait(1500)
    await page.evaluate(() => { window.__sons = [] })
    if (!(await page.getByPlaceholder(/Cf3, e4, O-O/).isVisible())) { await page.keyboard.press('/'); await wait(300) }
    const input = page.getByPlaceholder(/Cf3, e4, O-O/)
    await input.fill('e4'); await input.press('Enter')
    await page.waitForFunction(() => window.__sons.some((s) => s.som.endsWith(':opponent')), null, { timeout: 30000 }).catch(() => {})
    const s = await sons(page)
    check('/play: seu lance soa', s[0] === 'move:move', s.join(' '))
    check('/play: lance do computador soa como adversário', s.some((x) => x.endsWith(':opponent')), s.join(' '))
    const toggle = await page.getByRole('button', { name: 'Sons do tabuleiro' }).count()
    check('/play: botão de som no painel', toggle === 1, `botões=${toggle}`)
    await page.screenshot({ path: path.join(OUT, 'play-1280.png') })
  }

  // 5. Quiz de estilo: escolher um lance soa.
  {
    await page.goto(BASE + '/quiz', { waitUntil: 'networkidle' })
    await page.mouse.click(5, 300)
    await page.evaluate(() => { window.__sons = [] })
    // Responde a primeira opção até chegar a uma pergunta com tabuleiro e escolher um lance.
    let detalhe = 'nenhuma pergunta com tabuleiro'
    for (let i = 0; i < 15; i++) {
      if ((await sons(page)).some((x) => x.startsWith('move:'))) { detalhe = (await sons(page)).join(' '); break }
      const next = page.getByRole('button', { name: /próxima|continuar|ver resultado/i })
      if (await next.count()) { await next.first().click(); await wait(600); continue }
      // Pergunta com tabuleiro: opções com aria-pressed; a de abertura (gosto) não tem tabuleiro.
      const board = page.locator('main button[aria-pressed="false"]:not([disabled])')
      const opts = (await board.count()) ? board : page.locator('main button:not([aria-pressed])').filter({ hasNotText: /pular|biblioteca|próxima/i })
      if (!(await opts.count())) break
      await opts.first().click(); await wait(700)
    }
    if ((await sons(page)).some((x) => x.startsWith('move:'))) await page.screenshot({ path: path.join(OUT, 'quiz-1280.png') })
    const s = await sons(page)
    check('Quiz: escolher um lance soa', s.some((x) => x.startsWith('move:')), detalhe)
  }

  await browser.close()
  require('fs').writeFileSync(path.join(OUT, 'resultado-espiar-sons.json'), JSON.stringify(results, null, 2))
  process.exit(results.every((r) => r.ok) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
