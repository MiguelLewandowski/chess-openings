// The end of a lesson leads to the lesson after it, never back to an earlier pending one.
// Usage: BASE=http://localhost:4190 API=http://localhost:4191/api DB_CONTAINER=chess-proxlicao-db DB_NAME=chess_proxlicao OUT=. node fluxos.cjs
// (needs `playwright` resolvable, e.g. NODE_PATH=<folder>/node_modules). Users and their progress
// are made in the disposable database through `docker exec ... psql`.
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const { writeFileSync } = require('node:fs')
const path = require('node:path')

const BASE = process.env.BASE || 'http://localhost:4190'
const API = process.env.API || 'http://localhost:4191/api'
const OUT = process.env.OUT || '.'
const DB = process.env.DB_CONTAINER || 'chess-proxlicao-db'
const DB_NAME = process.env.DB_NAME || 'chess_proxlicao'
const ONLY = process.env.ONLY || 'abcd'
const PASS = require('node:crypto').randomUUID()
const PP = 'primeiros-passos-como-as-pecas-se-movem'
const FU = 'fundamentos-do-primeiro-lance-a-primeira-abertura'
const LONDON = 'sistema-londres'

const sql = (q) => execFileSync('docker', ['exec', DB, 'psql', '-U', 'admin', '-d', DB_NAME, '-At', '-c', q], { encoding: 'utf8' }).trim()
const log = []
const note = (step, ok, detail = '') => {
  log.push({ step, ok, detail })
  console.log(`${ok ? 'PASSOU' : 'FALHOU'}  ${step}${detail ? ' - ' + detail : ''}`)
}
const lessonId = (slug, order) => sql(`select l.id from "Lesson" l join "Opening" o on o.id = l."openingId" where o.slug = '${slug}' and l."order" = ${order}`)

async function register(email) {
  const res = await fetch(`${API}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASS, name: email.split('@')[0] }) })
  if (!res.ok) throw new Error(`register ${email}: ${res.status}`)
  return sql(`select id from "User" where email = '${email}'`)
}

// Marks lessons done the way the app does: progress on the lesson's main exercise. `due` puts
// their review in the past, so they are today's cards.
function completeLessons(userId, slug, orders, due = false) {
  sql(`insert into "UserProgress" (id, "userId", "exerciseId", "nextReview", "updatedAt")
    select gen_random_uuid()::text, '${userId}', e.id, now() ${due ? '-' : '+'} interval '1 day', now() from "Exercise" e
    join "Lesson" l on l.id = e."lessonId" join "Opening" o on o.id = l."openingId"
    where o.slug = '${slug}' and e."cardKind" is null and e.type = 'PRACTICE' and l."order" in (${orders.join(',')})
    on conflict do nothing`)
}

// The student's moves of an exercise's main line (of the lesson's practice, or of one exercise).
function practiceMoves({ lesson, exercise }) {
  const where = exercise ? `e.id = '${exercise}'` : `e."lessonId" = '${lesson}' and e.type = 'PRACTICE' and e."cardKind" is null`
  const q = `with recursive t as (
    select m.id, m.san, m."isOpponentResponse" op, 1 d from "Move" m join "Exercise" e on e.id = m."exerciseId"
      where ${where} and m."parentId" is null
    union all
    select m.id, m.san, m."isOpponentResponse", t.d + 1 from "Move" m join t on m."parentId" = t.id
  ) select distinct on (d) san, op from t order by d, id`
  return sql(q).split('\n').map((l) => l.split('|')).filter(([, op]) => op === 'f').map(([san]) => san)
}

async function login(browser, email) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  ctx.setDefaultTimeout(90000)
  ctx.setDefaultNavigationTimeout(120000)
  const page = await ctx.newPage()
  await page.goto(`${BASE}/login`)
  await page.fill('input[name=email]', email)
  await page.fill('input[name=password]', PASS)
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 }), page.click('button[type=submit]')])
  return { ctx, page }
}

async function playPractice(page, moves) {
  await page.keyboard.press('/')
  await page.waitForTimeout(400)
  for (const san of moves) {
    await page.locator('form input[type=text], form input:not([type])').last().fill(san)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(1500)
  }
}

// Opens a lesson, goes to its practice and plays it to the end screen.
async function finishLesson(page, url) {
  await page.goto(`${BASE}${url}`)
  const id = new URL(`${BASE}${url}`).pathname.split('/').pop()
  await page.getByRole('button', { name: /ir para a prática/ }).click()
  await page.waitForTimeout(1200)
  await playPractice(page, practiceMoves({ lesson: id }))
  await page.locator('#chapter-closing').waitFor()
}

// The main way on of a lesson's end, outside the trail (the quick review skipped if it shows).
async function plainNext(page) {
  const actions = page.locator('[data-closing-actions]')
  await actions.waitFor()
  await page.waitForTimeout(2500)
  const skip = actions.getByRole('button', { name: 'Pular' })
  if (await skip.count()) await skip.click()
  const link = actions.locator('a').first()
  return { link, label: (await link.innerText()).trim(), href: await link.getAttribute('href') }
}

;(async () => {
  const browser = await chromium.launch()
  const stamp = Date.now()

  // (a) Outside the trail: lessons 1-2 of Fundamentos done, lesson 5 opened and finished -> 6.
  if (ONLY.includes('a')) {
    const email = `fora-trilha-${stamp}@exemplo.dev`
    const user = await register(email)
    completeLessons(user, FU, [1, 2])
    const { ctx, page } = await login(browser, email)
    await finishLesson(page, `/lessons/${lessonId(FU, 5)}`)
    const { link, label, href } = await plainNext(page)
    note('(a) fora da trilha, licao 5 com a 3 pendente: botao "Proxima licao" aponta a licao 6', label.startsWith('Próxima lição') && href === `/lessons/${lessonId(FU, 6)}`, `${label} -> ${href} (licao 3 = ${lessonId(FU, 3)})`)
    await page.screenshot({ path: path.join(OUT, 'a-fim-licao-5-1280x720.png') })
    await Promise.all([page.waitForURL((u) => u.pathname === `/lessons/${lessonId(FU, 6)}`), link.click()])
    note('(a) o clique abre a licao 6', page.url().endsWith(`/lessons/${lessonId(FU, 6)}`), page.url().replace(BASE, ''))
    await ctx.close()
  }

  // (b) The London System, branches interleaved: 4 (only lesson of 1...e6) -> 5, 15 (last) -> the course.
  if (ONLY.includes('b')) {
    const email = `londres-${stamp}@exemplo.dev`
    await register(email)
    const { ctx, page } = await login(browser, email)
    await finishLesson(page, `/lessons/${lessonId(LONDON, 4)}`)
    let next = await plainNext(page)
    note('(b) Londres: fim do ramo 1...e6 (licao 4) leva a licao 5, nao a pagina do curso', next.href === `/lessons/${lessonId(LONDON, 5)}`, `${next.label} -> ${next.href}`)
    await page.screenshot({ path: path.join(OUT, 'b-londres-licao-4-1280x720.png') })
    await finishLesson(page, `/lessons/${lessonId(LONDON, 15)}`)
    next = await plainNext(page)
    note('(b) Londres: a ultima licao (15) leva a pagina do curso', next.href === `/openings/${LONDON}`, `${next.label} -> ${next.href}`)
    await ctx.close()
  }

  // (c) The trail: lessons 1-2 of the rules done, the step of the special moves opened (lesson 7).
  if (ONLY.includes('c')) {
    const email = `trilha-${stamp}@exemplo.dev`
    const user = await register(email)
    completeLessons(user, PP, [1, 2])
    const { ctx, page } = await login(browser, email)
    await page.goto(`${BASE}/trilha`)
    const pp7 = lessonId(PP, 7)
    const stepLink = page.locator(`a[href="/lessons/${pp7}?trilha=1"]`).first()
    note('(c) a trilha oferece o passo dos lances especiais (licao 7) com o primeiro passo pendente', (await stepLink.count()) > 0)
    await finishLesson(page, `/lessons/${pp7}?trilha=1`)
    const next = page.locator('[data-trail-next]').first()
    // Before the trail is read again, the button reads it on the click, from this lesson's step.
    const early = await next.getAttribute('href')
    await page.waitForFunction(() => /Próximo:/.test(document.querySelector('[data-trail-next]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {})
    const label = (await next.innerText()).trim()
    const href = await next.getAttribute('href')
    note('(c) trilha: fim da licao 7 com a 3 pendente aponta a licao 8, no mesmo passo', href === `/lessons/${lessonId(PP, 8)}?trilha=1`, `${label} -> ${href} (antes da releitura: ${early})`)
    await page.screenshot({ path: path.join(OUT, 'c-trilha-licao-7-1280x720.png') })
    // The click before the re-read: the follow address with the step goes on from it.
    await page.goto(`${BASE}/trilha/seguir?passo=special-moves`)
    note('(c) trilha: clique antes da releitura (/trilha/seguir?passo=...) tambem leva a licao 8', page.url().replace(BASE, '') === `/lessons/${lessonId(PP, 8)}?trilha=1`, page.url().replace(BASE, ''))
    // Finishing the whole step (8 and 9): the next step after it, not the earlier pending one.
    completeLessons(user, PP, [8])
    await finishLesson(page, `/lessons/${lessonId(PP, 9)}?trilha=1`)
    await page.waitForFunction(() => /Próximo:/.test(document.querySelector('[data-trail-next]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {})
    const after = page.locator('[data-trail-next]').first()
    const afterHref = await after.getAttribute('href')
    note('(c) trilha: fechar o passo dos lances especiais leva ao passo seguinte (licao 10), nao ao passo 1', afterHref === `/lessons/${lessonId(PP, 10)}?trilha=1`, `${(await after.innerText()).trim()} -> ${afterHref}`)
    await page.screenshot({ path: path.join(OUT, 'c-trilha-licao-9-1280x720.png') })
    await ctx.close()
  }

  // (d) The quick review: Londres 1-2 done and due today, lesson 5 finished -> the interlude, and
  // its way back is lesson 6.
  if (ONLY.includes('d')) {
    const email = `relampago-${stamp}@exemplo.dev`
    const user = await register(email)
    completeLessons(user, LONDON, [1, 2], true)
    const { ctx, page } = await login(browser, email)
    await finishLesson(page, `/lessons/${lessonId(LONDON, 5)}`)
    const quick = page.locator('[data-quick-review]')
    await quick.waitFor({ timeout: 30000 }).catch(() => {})
    const start = quick.getByRole('link', { name: 'Jogar agora' })
    const startHref = (await start.count()) ? await start.getAttribute('href') : null
    const back = startHref ? new URL(`${BASE}${startHref}`).searchParams.get('volta') : null
    note('(d) revisao relampago aparece e o "volta" e a licao 6', back === `/lessons/${lessonId(LONDON, 6)}`, `${startHref}`)
    await page.screenshot({ path: path.join(OUT, 'd-relampago-1280x720.png') })
    // Play the cards to the end and follow "Voltar de onde parei".
    await start.click()
    for (let i = 0; i < 3; i++) {
      await page.waitForURL(/relampago=/)
      const exercise = new URL(page.url()).searchParams.get('exercise')
      await page.waitForTimeout(1500)
      await playPractice(page, practiceMoves({ exercise }))
      await page.locator('#chapter-closing').waitFor()
      await page.waitForTimeout(2000)
      const way = page.locator('[data-closing-actions] a').first()
      const text = (await way.innerText()).trim()
      if (/Voltar de onde parei/.test(text)) {
        await Promise.all([page.waitForURL((u) => !u.search.includes('relampago')), way.click()])
        break
      }
      await way.click()
    }
    note('(d) o fim da revisao relampago ("Voltar de onde parei") abre a licao 6', page.url().replace(BASE, '') === `/lessons/${lessonId(LONDON, 6)}`, page.url().replace(BASE, ''))
    await ctx.close()
  }

  await browser.close()
  writeFileSync(path.join(OUT, `resultado-${ONLY}.json`), JSON.stringify(log, null, 2))
  process.exit(log.every((l) => l.ok) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(2) })
