// Proves the cards in a headless browser (17/12/2026): the "Cartões" chapter with the day's count
// in the menu, the deck page, the quick review at the end of a lesson ("Jogar agora" and "Pular"),
// its pace (not again on the very next lesson) and that none of it shows for a student with
// nothing due. A lesson is finished through the page's own recovery path: a practice report left
// in sessionStorage (as after a network drop) opens the lesson at its end and records it with
// the real API, so the test does not depend on playing the moves.
// Usage: BASE=http://localhost:3690 API=http://localhost:3691/api OUT=<folder> \
//        LESSONS=<lessonId:exerciseId,...> node provar-cartoes.cjs
// The student aluno@chess.dev must have due reviews (pnpm db:seed:reviews).
const { chromium } = require('playwright')
const { randomUUID } = require('crypto')

const BASE = process.env.BASE || 'http://localhost:3690'
const API = process.env.API || 'http://localhost:3691/api'
const OUT = process.env.OUT || '.'
const LESSONS = (process.env.LESSONS || '').split(',').filter(Boolean).map((pair) => {
  const [lesson, exercise] = pair.split(':')
  return { lesson, exercise }
})
if (LESSONS.length < 3) {
  console.error('LESSONS needs three lessonId:exerciseId pairs')
  process.exit(2)
}

const results = []
const check = (name, ok, detail = '') => {
  results.push({ check: name, ok: Boolean(ok), detail: String(detail).slice(0, 110) })
}

async function signIn(page, email, password) {
  await page.goto(`${BASE}/login`, { timeout: 120000 })
  await page.fill('input[name=email]', email)
  await page.fill('input[name=password]', password)
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 }), page.click('button[type=submit]')])
}

// Opens a lesson at the end of its practice, as a reload after a lost answer does.
async function finishLesson(page, { lesson, exercise }, query = '') {
  const report = JSON.stringify({ exerciseId: exercise, mistakes: 0, pieceHints: 0, revealedMoves: 0, attemptId: randomUUID() })
  await page.goto(`${BASE}/painel`)
  await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [`casa-philidor:pending-practice:${exercise}`, report])
  await page.goto(`${BASE}/lessons/${lesson}${query}`, { timeout: 120000 })
  await page.locator('section[aria-labelledby="chapter-closing"]').waitFor({ timeout: 60000 })
  // The decision comes once the run is saved (XP on the card).
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {})
  await page.waitForTimeout(1500)
}

const sidebarCount = (page) =>
  page.evaluate(() => {
    const link = document.querySelector('#app-sidebar a[href="/cartoes"]')
    return link ? (link.textContent || '').replace(/\s+/g, ' ').trim() : null
  })

;(async () => {
  const browser = await chromium.launch()

  // 1. A student with cards due: the chapter with its count, the page, the interlude.
  const desk = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const page = await desk.newPage()
  await signIn(page, 'aluno@chess.dev', 'aluno123')
  await page.goto(`${BASE}/painel`)
  await page.waitForTimeout(1200)
  const chapter = await sidebarCount(page)
  check('menu: capítulo Cartões com o número do dia', chapter && /Cartões\s*20/.test(chapter), chapter)
  await page.screenshot({ path: `${OUT}/painel-badge-1280x720.png` })

  await page.click('#app-sidebar a[href="/cartoes"]')
  await page.waitForURL('**/cartoes')
  await page.waitForTimeout(800)
  const deckText = await page.textContent('main')
  check('página: cartões para hoje', /20 cartões para hoje/.test(deckText), deckText.match(/\d+ cartões para hoje/)?.[0])
  check('página: lista por curso e tipo', /Sistema Londres/.test(deckText) && /Linhas \d+ · Críticas \d+ · Armadilhas \d+/.test(deckText), deckText.match(/Linhas[^A-Z]*/)?.[0])
  const reviewNow = page.getByRole('link', { name: 'Revisar agora' })
  check('página: botão Revisar agora leva a uma revisão', /\/lessons\/.+\?exercise=/.test((await reviewNow.getAttribute('href')) || ''), await reviewNow.getAttribute('href'))
  await page.screenshot({ path: `${OUT}/cartoes-1280x720.png` })

  // The interlude after the first lesson.
  await page.evaluate(() => localStorage.clear())
  await finishLesson(page, LESSONS[0])
  const interlude = page.locator('[data-quick-review]')
  check('fim de lição: revisão relâmpago aparece', await interlude.isVisible(), await interlude.textContent().catch(() => ''))
  const play = interlude.getByRole('link', { name: 'Jogar agora' })
  const playHref = (await play.getAttribute('href')) || ''
  check('interlúdio: Jogar leva a 3 cartões e volta à próxima lição', /relampago=3/.test(playHref) && /volta=%2Flessons%2F/.test(playHref), playHref)
  const nextHidden = !(await page.locator('[data-closing-actions] a', { hasText: 'Próxima lição' }).isVisible())
  check('interlúdio: ocupa o lugar do Próxima lição', nextHidden)
  await page.screenshot({ path: `${OUT}/interludio-1280x720.png` })
  const box = await interlude.boundingBox()
  check('interlúdio: cabe na tela sem rolar (1280x720)', box && box.y + box.height <= 720, box && Math.round(box.y + box.height))
  await interlude.getByRole('button', { name: 'Pular' }).click()
  await page.waitForTimeout(300)
  check('Pular: some o interlúdio e volta o Próxima lição', !(await interlude.isVisible()) && (await page.locator('[data-closing-actions] a', { hasText: 'Próxima lição' }).isVisible()))
  await page.screenshot({ path: `${OUT}/interludio-pulado-1280x720.png` })

  // Not again on the very next lesson (two lessons and ten minutes between interludes).
  await finishLesson(page, LESSONS[1])
  check('ritmo: não volta na lição seguinte', !(await page.locator('[data-quick-review]').isVisible()))

  // A new pace (as after ten minutes): play the interlude.
  await page.evaluate(() => localStorage.clear())
  await finishLesson(page, LESSONS[2])
  const again = page.locator('[data-quick-review]')
  const href = (await again.getByRole('link', { name: 'Jogar agora' }).getAttribute('href')) || ''
  const exercise = new URL(href, BASE).searchParams.get('exercise')
  const report = JSON.stringify({ exerciseId: exercise, mistakes: 0, pieceHints: 0, revealedMoves: 0, attemptId: randomUUID() })
  await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [`casa-philidor:pending-practice:${exercise}`, report])
  await again.getByRole('link', { name: 'Jogar agora' }).click()
  await page.waitForURL((u) => u.searchParams.get('relampago') === '3', { timeout: 60000 })
  await page.locator('section[aria-labelledby="chapter-closing"]').waitFor({ timeout: 60000 })
  await page.waitForTimeout(2000)
  const nextCard = await page.locator('[data-closing-actions] a').first()
  const nextText = ((await nextCard.textContent()) || '').trim()
  const nextHref = (await nextCard.getAttribute('href')) || ''
  check('Jogar: cartão gravado e segue para o próximo (faltam 2)', /Próximo cartão \(faltam 2\)/.test(nextText) && /relampago=2/.test(nextHref), `${nextText} → ${nextHref}`)
  await page.screenshot({ path: `${OUT}/relampago-cartao-1280x720.png` })
  await desk.close()

  // 2. Phone: the tab with the count, the page and the interlude.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  const mobile = await phone.newPage()
  await signIn(mobile, 'aluno@chess.dev', 'aluno123')
  await mobile.goto(`${BASE}/cartoes`)
  await mobile.waitForTimeout(1000)
  const tab = await mobile.evaluate(() => (document.querySelector('nav.wood-tabs a[href="/cartoes"]')?.textContent || '').trim())
  check('celular: aba Cartões com o número', /Cartões\s*\d+|\d+.*Cartões/.test(tab), tab)
  await mobile.screenshot({ path: `${OUT}/cartoes-390x844.png` })
  await mobile.evaluate(() => localStorage.clear())
  await finishLesson(mobile, LESSONS[3] || LESSONS[0])
  const phoneInterlude = mobile.locator('[data-quick-review]')
  check('celular: interlúdio aparece', await phoneInterlude.isVisible())
  await phoneInterlude.scrollIntoViewIfNeeded()
  await mobile.screenshot({ path: `${OUT}/interludio-390x844.png` })
  await phone.close()

  // 3. A student with nothing due: no count, an empty deck, no interlude.
  const email = `sem-cartoes-${Date.now()}@exemplo.dev`
  const register = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'senha-segura-123', name: 'Sem Cartões' }),
  })
  check('aluno novo criado', register.ok, register.status)
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const blank = await fresh.newPage()
  await signIn(blank, email, 'senha-segura-123')
  await blank.goto(`${BASE}/painel`)
  await blank.waitForTimeout(1200)
  const plain = await sidebarCount(blank)
  check('sem cartão: menu sem número', plain === 'ii Cartões' || plain === 'Cartões' || !/\d/.test(plain.replace(/^ii\s*/i, '')), plain)
  await blank.goto(`${BASE}/cartoes`)
  await blank.waitForTimeout(800)
  check('sem cartão: página com o baralho vazio', /O baralho ainda está vazio/.test(await blank.textContent('main')))
  await blank.screenshot({ path: `${OUT}/cartoes-vazio-1280x720.png` })
  await finishLesson(blank, LESSONS[0])
  check('sem cartão: fim de lição sem interlúdio', !(await blank.locator('[data-quick-review]').isVisible()))
  await blank.screenshot({ path: `${OUT}/fim-sem-cartao-1280x720.png` })
  await fresh.close()

  await browser.close()
  console.table(results)
  process.exit(results.every((r) => r.ok) ? 0 : 1)
})().catch((e) => {
  console.error(e)
  process.exit(2)
})
