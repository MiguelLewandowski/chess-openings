// The beginner's trail, end to end, as a new visitor: landing -> "Comece do zero" -> first lesson
// (guided, no sign-up) -> done -> back to the trail -> the other lessons of the first step ->
// the step is ticked and "Continuar" points at the next one -> the dashboard shows the card.
// Also the one question of a first visit on the dashboard. Prints at 390 and 1280.
// Usage: BASE=http://localhost:3301 DB_CONTAINER=chessopenings_trilha OUT=. node fluxo-trilha.cjs
// (needs the `playwright` package resolvable, e.g. NODE_PATH=<folder>/node_modules). The lesson
// moves are read from the disposable database through `docker exec ... psql`.
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const { writeFileSync } = require('node:fs')
const path = require('node:path')

const BASE = process.env.BASE || 'http://localhost:3301'
const OUT = process.env.OUT || '.'
const DB = process.env.DB_CONTAINER || 'chessopenings_trilha'
const DB_NAME = process.env.DB_NAME || 'chessopenings_trilha'

// The student's moves of the main practice of a lesson, following the first child at each step.
function practiceMoves(lessonId) {
  const sql = `with recursive t as (
    select m.id, m.san, m."isOpponentResponse" op, 1 d from "Move" m join "Exercise" e on e.id = m."exerciseId"
      where e."lessonId" = '${lessonId.replace(/'/g, '')}' and e.type = 'PRACTICE' and e."cardKind" is null and m."parentId" is null
    union all
    select m.id, m.san, m."isOpponentResponse", t.d + 1 from "Move" m join t on m."parentId" = t.id
  ) select distinct on (d) san, op from t order by d, id`
  const out = execFileSync('docker', ['exec', DB, 'psql', '-U', 'admin', '-d', DB_NAME, '-At', '-c', sql], { encoding: 'utf8' })
  return out.trim().split('\n').map((l) => l.split('|')).filter(([, op]) => op === 'f').map(([san]) => san)
}

async function square(page, sq) {
  const b = await page.locator('cg-board').first().boundingBox()
  const f = sq.charCodeAt(0) - 97
  const r = Number(sq[1]) - 1
  return { x: b.x + ((f + 0.5) * b.width) / 8, y: b.y + ((7 - r + 0.5) * b.height) / 8 }
}

async function drag(page, from, to) {
  const a = await square(page, from)
  const c = await square(page, to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(c.x, c.y, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(1500)
}

// Plays the practice from memory with the keyboard input ("Jogar pelo teclado").
async function playPractice(page, moves) {
  await page.keyboard.press('/')
  await page.waitForTimeout(400)
  for (const san of moves) {
    await page.locator('form input[type=text], form input:not([type])').last().fill(san)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(1900)
  }
  await page.getByText(/Perfeito|Certo|Muito bem|Boa/).first().waitFor({ timeout: 20000 }).catch(() => {})
}

const lessonId = (url) => new URL(url).pathname.split('/').pop()

;(async () => {
  const browser = await chromium.launch()
  // A loaded machine (dev servers of other work) can take a while: generous waits.
  const slow = async (context) => { context.setDefaultTimeout(90000); context.setDefaultNavigationTimeout(120000); return context }
  const log = []
  const note = (step, ok, detail = '') => {
    log.push({ step, ok, detail })
    console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${step}${detail ? ' - ' + detail : ''}`)
  }

  // 1. Landing with the call, at both widths.
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const ctx = await slow(await browser.newContext({ viewport: { width: w, height: h } }))
    const page = await ctx.newPage()
    await page.goto(`${BASE}/`)
    const call = page.getByRole('button', { name: /Comece do zero/ })
    await call.waitFor()
    const box = await call.boundingBox()
    note(`landing ${w}: chamada "Comece do zero" visivel sem rolar`, box !== null && box.y + box.height <= h, `topo da chamada em y=${Math.round(box?.y ?? -1)}`)
    await page.screenshot({ path: path.join(OUT, `landing-${w}.png`) })
    await ctx.close()
  }

  // 2. The visitor's run, on a desktop.
  const ctx = await slow(await browser.newContext({ viewport: { width: 1280, height: 800 } }))
  const page = await ctx.newPage()
  await page.goto(`${BASE}/`)
  const started = Date.now()
  await Promise.all([page.waitForURL(/\/lessons\//, { timeout: 120000 }), page.getByRole('button', { name: /Comece do zero/ }).click()])
  const first = page.url()
  note('landing -> primeira licao guiada, como passo da trilha, sem cadastro', /primeira=1/.test(first) && /trilha=1/.test(first), first.replace(BASE, ''))
  await page.waitForTimeout(2500)
  // Guided watch: the line of "O peão" along the arrows, then from memory.
  for (const [a, b] of [['e2', 'e4'], ['e4', 'e5'], ['e5', 'd6']]) await drag(page, a, b)
  await page.getByRole('button', { name: /Agora/ }).click()
  await page.waitForTimeout(2000)
  await playPractice(page, practiceMoves(lessonId(first)))
  const back = page.getByRole('link', { name: /Voltar à trilha/ }).last()
  const seconds = Math.round((Date.now() - started) / 1000)
  note('primeira licao concluida e o fim oferece "Voltar a trilha"', await back.isVisible(), `${seconds} s do clique na landing ate o fim (com as pausas do robo)`)
  await page.screenshot({ path: path.join(OUT, 'licao-fim-1280.png') })
  await Promise.all([page.waitForURL(/\/trilha/), back.click()])
  const afterOne = await page.locator('[aria-current=step]').innerText()
  note('trilha marca 1 de 4 licoes no primeiro passo', /1 de 4/.test(await page.locator('li', { hasText: 'Peão, torre, bispo e dama' }).last().innerText()), afterOne.replace(/\s+/g, ' ').slice(0, 80))

  // The other three lessons of the first step, each opened by "Continuar a trilha".
  for (let i = 0; i < 3; i++) {
    await Promise.all([page.waitForURL(/\/lessons\//), page.getByRole('link', { name: /Continuar a trilha/ }).click()])
    const id = lessonId(page.url())
    await page.waitForTimeout(2000)
    await page.getByRole('button', { name: /ir para a prática/ }).click()
    await page.waitForTimeout(1500)
    await playPractice(page, practiceMoves(id))
    await Promise.all([page.waitForURL(/\/trilha/), page.getByRole('link', { name: /Voltar à trilha/ }).last().click()])
  }
  const firstStep = await page.locator('li', { hasText: 'Peão, torre, bispo e dama' }).last().innerText()
  note('primeiro passo marcado como feito', /4 de 4/.test(firstStep) && /feito/.test(firstStep), firstStep.replace(/\s+/g, ' ').slice(0, 90))
  const continueHref = await page.getByRole('link', { name: /Continuar a trilha/ }).getAttribute('href')
  const current = await page.locator('[aria-current=step]').innerText()
  note('"Continuar a trilha" aponta o passo seguinte (Cavalo e rei)', /Cavalo e rei/.test(current) && /^\/lessons\/.+\?trilha=1$/.test(continueHref ?? ''), `${continueHref} · ${current.replace(/\s+/g, ' ').slice(0, 60)}`)
  await page.screenshot({ path: path.join(OUT, 'trilha-1280.png'), fullPage: false })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(OUT, 'trilha-390.png') })

  // Dashboard card.
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${BASE}/painel`)
  const card = page.locator('section[aria-labelledby=sua-trilha]')
  const cardText = (await card.innerText().catch(() => '')).replace(/\s+/g, ' ')
  note('painel mostra o cartao "Sua trilha" com a fase e o proximo passo', /fase 0, Regras/.test(cardText) && /Cavalo e rei/.test(cardText), cardText.slice(0, 100))
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: path.join(OUT, 'painel-cartao-1280.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: path.join(OUT, 'painel-cartao-390.png') })
  await ctx.close()

  // 3. A first visit straight to the dashboard: the one question.
  const fresh = await slow(await browser.newContext({ viewport: { width: 1280, height: 800 } }))
  const p2 = await fresh.newPage()
  await p2.goto(`${BASE}/login`)
  await Promise.all([p2.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }), p2.getByRole('button', { name: 'Entrar como visitante' }).click()])
  await p2.goto(`${BASE}/painel`)
  const ask = p2.locator('section[aria-labelledby=sabe-mexer]')
  const askText = (await ask.innerText().catch(() => '')).replace(/\s+/g, ' ')
  note('primeiro acesso ao painel pergunta "Voce ja sabe mexer as pecas?"', /mexer as peças/.test(askText), askText.slice(0, 90))
  await ask.scrollIntoViewIfNeeded()
  await p2.screenshot({ path: path.join(OUT, 'painel-pergunta-1280.png') })
  await Promise.all([p2.waitForURL(/\/trilha/), ask.getByRole('link', { name: /Ainda não/ }).click()])
  note('"Ainda nao" leva a trilha', p2.url().endsWith('/trilha'))
  await p2.goto(`${BASE}/openings`)
  note('biblioteca tem a entrada da trilha', await p2.getByRole('link', { name: /Nunca jogou\? Comece do zero/ }).isVisible())
  await p2.screenshot({ path: path.join(OUT, 'biblioteca-entrada-1280.png') })
  await fresh.close()

  await browser.close()
  writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(log, null, 2))
  process.exit(log.every((l) => l.ok) ? 0 : 1)
})()
