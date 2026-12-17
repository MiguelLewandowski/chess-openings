// PR #153: the trail's way in for anyone, and "Next step" straight on from a lesson and a game.
// Usage: BASE=http://localhost:3390 API=http://localhost:3391/api DB_CONTAINER=chessopenings_trilha2 OUT=. node fluxos.cjs
// (needs `playwright` and `chess.js` resolvable, e.g. NODE_PATH=<folder>/node_modules). Users and
// their progress are made in the disposable database through `docker exec ... psql`.
const { chromium } = require('playwright')
const { Chess } = require('chess.js')
const { execFileSync } = require('node:child_process')
const { writeFileSync } = require('node:fs')
const path = require('node:path')

const BASE = process.env.BASE || 'http://localhost:3390'
const API = process.env.API || 'http://localhost:3391/api'
const OUT = process.env.OUT || '.'
const DB = process.env.DB_CONTAINER || 'chessopenings_trilha2'
const DB_NAME = process.env.DB_NAME || DB
const ONLY = process.env.ONLY || 'abc'
// Throwaway students of this run, each with a password made up here.
const STUDENT_PASS = require('node:crypto').randomUUID()
const PP = 'primeiros-passos-como-as-pecas-se-movem'
const FU = 'fundamentos-do-primeiro-lance-a-primeira-abertura'

const sql = (q) => execFileSync('docker', ['exec', DB, 'psql', '-U', 'admin', '-d', DB_NAME, '-At', '-c', q], { encoding: 'utf8' }).trim()
const log = []
const note = (step, ok, detail = '') => {
  log.push({ step, ok, detail })
  console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${step}${detail ? ' - ' + detail : ''}`)
}

async function register(email) {
  const res = await fetch(`${API}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: STUDENT_PASS, name: email.split('@')[0] }) })
  if (!res.ok) throw new Error(`register ${email}: ${res.status}`)
  return sql(`select id from "User" where email = '${email}'`)
}

// Marks lessons done the way the app does: progress on the lesson's main exercise.
function completeLessons(userId, slug, orders) {
  sql(`insert into "UserProgress" (id, "userId", "exerciseId", "nextReview", "updatedAt")
    select gen_random_uuid()::text, '${userId}', e.id, now() + interval '1 day', now() from "Exercise" e
    join "Lesson" l on l.id = e."lessonId" join "Opening" o on o.id = l."openingId"
    where o.slug = '${slug}' and e."cardKind" is null and e.type = 'PRACTICE' and l."order" in (${orders.join(',')})
    on conflict do nothing`)
}

function practiceMoves(lessonId) {
  const q = `with recursive t as (
    select m.id, m.san, m."isOpponentResponse" op, 1 d from "Move" m join "Exercise" e on e.id = m."exerciseId"
      where e."lessonId" = '${lessonId}' and e.type = 'PRACTICE' and e."cardKind" is null and m."parentId" is null
    union all
    select m.id, m.san, m."isOpponentResponse", t.d + 1 from "Move" m join t on m."parentId" = t.id
  ) select distinct on (d) san, op from t order by d, id`
  return sql(q).split('\n').map((l) => l.split('|')).filter(([, op]) => op === 'f').map(([san]) => san)
}

// One sign-in per student, its session reused at both widths: the login is rate limited (5/min).
const sessions = new Map()
async function login(context, email, password = STUDENT_PASS) {
  if (sessions.has(email)) {
    await context.addCookies(sessions.get(email))
    const page = await context.newPage()
    await page.goto(`${BASE}/painel`)
    return page
  }
  const page = await context.newPage()
  await page.goto(`${BASE}/login`)
  await page.fill('input[name=email]', email)
  await page.fill('input[name=password]', password)
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }), page.click('button[type=submit]')])
  sessions.set(email, await context.cookies())
  return page
}

async function newContext(browser, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra })
  ctx.setDefaultTimeout(90000)
  ctx.setDefaultNavigationTimeout(120000)
  return ctx
}

async function playPractice(page, moves) {
  await page.keyboard.press('/')
  await page.waitForTimeout(400)
  for (const san of moves) {
    await page.locator('form input[type=text], form input:not([type])').last().fill(san)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(1800)
  }
}

// The position on the board, read from chessground's pieces (white at the bottom).
async function boardFen(page) {
  const pieces = await page.$$eval('cg-board piece', (els) => {
    const board = els[0].parentElement.getBoundingClientRect()
    return els.filter((el) => !el.classList.contains('ghost')).map((el) => {
      const r = el.getBoundingClientRect()
      return { cls: el.className, file: Math.round(((r.left - board.left) / board.width) * 8), rank: 7 - Math.round(((r.top - board.top) / board.height) * 8) }
    })
  })
  const grid = Array.from({ length: 8 }, () => Array(8).fill(null))
  const letter = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' }
  for (const p of pieces) {
    const [color, role] = p.cls.split(' ')
    grid[p.rank][p.file] = color === 'white' ? letter[role].toUpperCase() : letter[role]
  }
  const rows = []
  for (let rank = 7; rank >= 0; rank--) {
    let row = ''
    let empty = 0
    for (let file = 0; file < 8; file++) {
      const c = grid[rank][file]
      if (!c) empty++
      else { if (empty) row += empty; empty = 0; row += c }
    }
    if (empty) row += empty
    rows.push(row)
  }
  return `${rows.join('/')} w - - 0 1`
}

async function square(page, sq) {
  const b = await page.locator('cg-board').first().boundingBox()
  const f = sq.charCodeAt(0) - 97
  const r = Number(sq[1]) - 1
  return { x: b.x + ((f + 0.5) * b.width) / 8, y: b.y + ((7 - r + 0.5) * b.height) / 8 }
}

// Plays `count` moves of White against the bot: a quiet legal move each turn (no capture, so the
// game does not end early), dragged on the board, waiting for the bot's reply.
async function playMoves(page, count) {
  for (let i = 0; i < count; i++) {
    await page.getByText('Sua vez').first().waitFor({ timeout: 60000 })
    const game = new Chess(await boardFen(page))
    const moves = game.moves({ verbose: true }).filter((m) => !m.captured && !m.promotion && m.piece !== 'k')
    const move = moves[(i * 7) % moves.length] ?? game.moves({ verbose: true })[0]
    const a = await square(page, move.from)
    const c = await square(page, move.to)
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(c.x, c.y, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(700)
  }
  await page.getByText('Sua vez').first().waitFor({ timeout: 60000 })
}

async function resign(page) {
  await page.getByRole('button', { name: 'Desistir' }).click()
  await page.getByRole('button', { name: 'Confirmar desistência' }).click()
  await page.getByRole('dialog').waitFor()
}

;(async () => {
  const browser = await chromium.launch()
  const stamp = Date.now()

  // (a) Someone who studies an opening and answered "I already know": the old dashboard showed
  // them no way in. Now the sidebar (or the phone menu) and a line on the dashboard.
  if (ONLY.includes('a')) {
  const emailA = `ja-sei-${stamp}@exemplo.dev`
  const userA = await register(emailA)
  completeLessons(userA, 'sistema-londres', [1])
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const ctx = await newContext(browser, { width: w, height: h }, w < 500 ? { isMobile: true, hasTouch: true } : {})
    await ctx.addCookies([{ name: 'trail-knows-moves', value: userA, url: BASE }])
    const page = await login(ctx, emailA)
    await page.goto(`${BASE}/painel`)
    const line = page.getByRole('link', { name: /Trilha do zero aos 1000/ })
    await line.waitFor({ timeout: 30000 }).catch(() => {})
    const card = await page.locator('section[aria-labelledby=sua-trilha]').count()
    note(`(a) ${w}: painel mostra a linha "Trilha do zero aos 1000" e nao o cartao grande`, (await line.isVisible()) && card === 0)
    await line.scrollIntoViewIfNeeded()
    await page.screenshot({ path: path.join(OUT, `a-painel-${w}x${h}.png`) })
    if (w > 500) {
      const side = page.locator('#app-sidebar a[href="/trilha"]')
      note('(a) 1280: barra lateral tem "Do zero aos 1000"', await side.isVisible(), await side.innerText())
      await Promise.all([page.waitForURL(/\/trilha$/), side.click()])
      note('(a) 1280: o item da barra leva a /trilha', page.url().endsWith('/trilha'))
      await page.screenshot({ path: path.join(OUT, `a-trilha-${w}x${h}.png`) })
    } else {
      await page.click('button[aria-controls=app-drawer]')
      const drawer = page.locator('#app-drawer a[href="/trilha"]')
      await drawer.waitFor()
      note('(a) 390: menu do celular tem "Do zero aos 1000"', await drawer.isVisible())
      await page.screenshot({ path: path.join(OUT, `a-menu-${w}x${h}.png`) })
      await Promise.all([page.waitForURL(/\/trilha$/), drawer.click()])
      note('(a) 390: o item do menu leva a /trilha', page.url().endsWith('/trilha'))
      await page.screenshot({ path: path.join(OUT, `a-trilha-${w}x${h}.png`) })
    }
    await ctx.close()
  }

  }

  // (b) A lesson opened by the trail: its end names the next step and goes straight to it.
  if (ONLY.includes('b')) {
  const emailB = `licao-${stamp}@exemplo.dev`
  await register(emailB)
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const ctx = await newContext(browser, { width: w, height: h }, w < 500 ? { isMobile: true, hasTouch: true } : {})
    const page = await login(ctx, emailB)
    await page.goto(`${BASE}/trilha`)
    const cont = page.getByRole('link', { name: /Começar do zero|Continuar a trilha/ }).first()
    await Promise.all([page.waitForURL(/\/lessons\//), cont.click()])
    const lessonId = new URL(page.url()).pathname.split('/').pop()
    await page.waitForTimeout(2000)
    await page.getByRole('button', { name: /ir para a prática/ }).click()
    await page.waitForTimeout(1500)
    await playPractice(page, practiceMoves(lessonId))
    const next = page.locator('[data-trail-next]').first()
    await next.waitFor()
    await page.waitForFunction(() => /Próximo:/.test(document.querySelector('[data-trail-next]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {})
    const label = (await next.innerText()).trim()
    const href = await next.getAttribute('href')
    const box = await next.boundingBox()
    note(`(b) ${w}: fim da licao diz "Proximo: ..." e aponta a proxima licao da trilha`, /^Próximo: /.test(label) && /^\/lessons\/.+\?trilha=1$/.test(href ?? ''), `${label} -> ${href}`)
    note(`(b) ${w}: botao a vista sem rolar`, box !== null && box.y + box.height <= h, `fundo em y=${Math.round((box?.y ?? 0) + (box?.height ?? 0))} de ${h}`)
    note(`(b) ${w}: link "Ver a trilha" no fim`, await page.getByRole('link', { name: 'Ver a trilha' }).first().isVisible())
    await page.screenshot({ path: path.join(OUT, `b-fim-licao-${w}x${h}.png`) })
    await Promise.all([page.waitForURL((u) => u.pathname.startsWith('/lessons/') && !u.pathname.endsWith(lessonId)), next.click()])
    note(`(b) ${w}: o clique leva direto ao passo seguinte (outra licao, sem passar por /trilha)`, page.url().includes('trilha=1'), page.url().replace(BASE, ''))
    await ctx.close()
  }

  }

  // (c) A whole game against Bento from the trail; then a short one.
  if (ONLY.includes('c')) {
  const emailC = `partida-${stamp}@exemplo.dev`
  const userC = await register(emailC)
  completeLessons(userC, PP, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  completeLessons(userC, FU, [3])
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const ctx = await newContext(browser, { width: w, height: h }, w < 500 ? { isMobile: true, hasTouch: true } : {})
    const page = await login(ctx, emailC)
    if (w > 500) {
      await page.goto(`${BASE}/trilha`)
      await Promise.all([page.waitForURL(/\/play/), page.getByRole('link', { name: /Continuar a trilha/ }).click()])
      note('(c) "Continuar a trilha" abre a partida contra o Bento', /level=l400/.test(page.url()) && /from=%2Ftrilha/.test(page.url()), page.url().replace(BASE, ''))
    } else {
      await page.goto(`${BASE}/play?level=l400&from=%2Ftrilha`)
    }
    await page.getByRole('button', { name: /^(Jogar|Começar a partida)$/ }).click()
    await page.locator('cg-board').first().waitFor()
    await page.waitForTimeout(1500)
    if (w > 500) {
      // A few more than the 10 needed: a drag the board refuses (a check to answer) is not a move.
      await playMoves(page, 13)
      await resign(page)
      const next = page.getByRole('dialog').locator('[data-trail-next]')
      await page.waitForFunction(() => /Próximo:/.test(document.querySelector('[role=dialog] [data-trail-next]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {})
      const label = (await next.innerText().catch(() => '')).trim()
      const dialog = (await page.getByRole('dialog').innerText()).replace(/\s+/g, ' ')
      note('(c) partida inteira (10+ lances) vinda da trilha: botao principal "Proximo: ..."', /^Próximo: /.test(label), label)
      note('(c) fecho da fase 0 aparece no fim da partida', /Fase 0 concluída/.test(dialog), dialog.slice(0, 160))
      note('(c) "Revisar" e "Nova partida" como secundarios', /Revisar/.test(dialog) && /Nova partida/.test(dialog))
      await page.screenshot({ path: path.join(OUT, `c-partida-inteira-${w}x${h}.png`) })
      const href = await next.getAttribute('href')
      await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/play')), next.click()])
      note('(c) o clique leva direto ao passo seguinte', page.url().includes('/lessons/') && page.url().includes('trilha=1'), `${href} -> ${page.url().replace(BASE, '')}`)
      await page.goBack()
      await page.getByRole('button', { name: /^(Jogar|Começar a partida)$/ }).click().catch(() => {})
      await page.locator('cg-board').first().waitFor()
      await page.waitForTimeout(1500)
    }
    // A short game: 2 moves and resign.
    await playMoves(page, 2)
    await resign(page)
    await page.getByText(/não conta para a trilha/).first().waitFor({ timeout: 30000 }).catch(() => {})
    const dialog = (await page.getByRole('dialog').innerText()).replace(/\s+/g, ' ')
    const primary = await page.getByRole('dialog').locator('button[data-autofocus]').first().innerText().catch(() => '')
    const nextCount = await page.getByRole('dialog').locator('[data-trail-next]').count()
    note(`(c) ${w}: partida curta diz que nao conta e destaca "Nova partida"`, /Esta partida não conta para a trilha: jogue uma inteira, desde o início/.test(dialog) && /Nova partida/.test(primary) && nextCount === 0, dialog.slice(0, 160))
    await page.screenshot({ path: path.join(OUT, `c-partida-curta-${w}x${h}.png`) })
    await ctx.close()
  }

  }

  await browser.close()
  writeFileSync(path.join(OUT, `resultado-${ONLY}.json`), JSON.stringify(log, null, 2))
  process.exit(log.every((l) => l.ok) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
