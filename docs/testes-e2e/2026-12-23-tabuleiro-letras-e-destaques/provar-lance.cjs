// Plays in a headless browser and listens to what the board answers: one flash of "Certo!" and one
// bump of the combo per right move, the ring and the pieces under reduced motion, the sounds of the
// guided first lesson, one closing sound at the end of the quick puzzles, "Meta do dia batida!"
// only in the lesson that reaches the goal, and the 40 px speaker button on every training screen.
// It signs up a throwaway account (local database only) because it finishes lessons.
// Usage: BASE=http://localhost:3000 LONDON=<lesson id> PAWN=<id> QUEEN=<id> OUT=<folder> node provar-lance.cjs
// LONDON: "Armadilha: o Gambito Englund"; PAWN and QUEEN: "O peão" and "A dama" of "Primeiros passos".
// (needs `playwright-core` resolvable, e.g. NODE_PATH=<folder>/node_modules, and Chrome). Exit 1 if any case fails.
const { chromium } = require('playwright-core')

const { BASE = 'http://localhost:3000', LONDON, PAWN, QUEEN, OUT = '' } = process.env
if (!LONDON || !PAWN || !QUEEN) {
  console.error('LONDON, PAWN and QUEEN (lesson ids) are required')
  process.exit(2)
}
let failures = 0
const report = (ok, name, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${name}${detail ? `  ${detail}` : ''}`)
}

// Runs before the page: notes every sound, every animation that starts and every sliding piece.
function listen() {
  window.__sounds = []
  window.__animations = []
  window.__slid = false
  window.addEventListener('chess-openings:sound-played', (e) => window.__sounds.push(e.detail))
  document.addEventListener('animationstart', (e) => window.__animations.push(e.animationName), true)
  const watch = () => {
    if (document.querySelector('cg-board piece.anim')) window.__slid = true
    requestAnimationFrame(watch)
  }
  requestAnimationFrame(watch)
}
const take = (page) =>
  page.evaluate(() => {
    const seen = { sounds: window.__sounds, animations: window.__animations, slid: window.__slid }
    window.__sounds = []
    window.__animations = []
    window.__slid = false
    return seen
  })

async function clickSquare(page, name) {
  const point = await page.evaluate((square) => {
    const board = document.querySelector('cg-board').getBoundingClientRect()
    const white = document.querySelector('cg-board').closest('.cg-wrap').classList.contains('orientation-white')
    const column = 'abcdefgh'.indexOf(square[0])
    const row = Number(square[1]) - 1
    return { x: board.left + ((white ? column : 7 - column) + 0.5) * (board.width / 8), y: board.top + ((white ? 7 - row : row) + 0.5) * (board.height / 8) }
  }, name)
  await page.mouse.click(point.x, point.y)
}
async function play(page, uci) {
  await clickSquare(page, uci.slice(0, 2))
  await page.waitForTimeout(60)
  await clickSquare(page, uci.slice(2, 4))
}

// Any legal move of the side to play, found as a person would: click a piece, look at the dots.
async function playAnything(page) {
  const own = await page.evaluate(() => {
    const color = document.querySelector('.cg-wrap').classList.contains('orientation-white') ? 'white' : 'black'
    return [...document.querySelectorAll('cg-board piece')].filter((p) => p.classList.contains(color)).map((p) => p.cgKey)
  })
  for (const square of own.reverse()) {
    await clickSquare(page, square)
    await page.waitForTimeout(40)
    const dest = await page.evaluate(() => document.querySelector('cg-board square.move-dest')?.cgKey)
    if (dest) {
      await clickSquare(page, dest)
      return
    }
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const signUp = await (await browser.newContext()).newPage()
  await signUp.goto(`${BASE}/register`, { timeout: 120000 })
  await signUp.waitForTimeout(1500)
  await signUp.fill('input[name=name]', 'QA Lance')
  await signUp.fill('input[name=email]', `qa-lance-${Date.now()}@chess.dev`)
  await signUp.fill('input[name=password]', 'qa123456lance')
  await Promise.all([signUp.waitForURL((u) => !u.pathname.startsWith('/register'), { timeout: 120000 }), signUp.click('button[type=submit]')])
  const state = await signUp.context().storageState()
  await signUp.context().close()

  const open = async (path, options = {}) => {
    const ctx = await browser.newContext({ storageState: state, viewport: { width: 1280, height: 720 }, ...options })
    const page = await ctx.newPage()
    await page.addInitScript(listen)
    await page.goto(BASE + path, { waitUntil: 'load', timeout: 120000 })
    await page.waitForTimeout(1800)
    return page
  }
  const toPractice = async (page) => {
    await page.locator('button:visible', { hasText: /ir para a prática/i }).first().click()
    await page.waitForTimeout(900)
  }
  const count = (list, name) => list.filter((n) => n === name).length

  // One answer per move, with and without movement.
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await open(`/lessons/${LONDON}`, { reducedMotion })
    const label = reducedMotion === 'reduce' ? 'movimento reduzido' : 'movimento normal'
    await toPractice(page)
    await take(page)
    await play(page, 'd2d4')
    await page.waitForTimeout(280)
    const ring = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.board-flash') ?? document.body).opacity) * (document.querySelector('.board-flash') ? 1 : 0))
    await page.waitForTimeout(1200)
    let seen = await take(page)
    report(count(seen.animations, 'habit-glow') === 1, `${label}: "Certo!" acende uma vez no lance com resposta`, `${count(seen.animations, 'habit-glow')} vez(es)`)
    report(count(seen.sounds, 'correct') === 1, `${label}: uma nota de acerto`, seen.sounds.join(' '))
    if (reducedMotion === 'reduce') {
      report(ring > 0.5, `${label}: anel aceso 280 ms depois do lance`, `opacidade ${ring}`)
      report(!seen.slid, `${label}: nenhuma peça desliza`)
    } else {
      report(seen.slid, `${label}: as peças seguem deslizando`)
      await play(page, 'd4e5')
      await page.waitForTimeout(1500)
      seen = await take(page)
      report(count(seen.animations, 'habit-glow') === 1 && count(seen.animations, 'habit-bump') === 1, `${label}: segundo acerto, um brilho e um pulo do combo`, seen.animations.join(' '))
    }
    await page.context().close()
  }

  // The guided first lesson answers aloud. It follows the demonstration line, not the practice one.
  {
    const page = await open(`/lessons/${PAWN}?primeira=1`)
    await take(page)
    await play(page, 'f4f5')
    await page.waitForTimeout(700)
    const miss = (await take(page)).sounds
    await play(page, 'e2e4')
    await page.waitForTimeout(700)
    const hit = (await take(page)).sounds
    report(count(miss, 'wrong') === 1, 'primeira lição: o erro soa', miss.join(' ') || 'silêncio')
    report(count(hit, 'correct') === 1, 'primeira lição: o acerto soa', hit.join(' ') || 'silêncio')
    await page.context().close()
  }

  // The speaker button.
  for (const [width, height] of [[1280, 720], [390, 844], [360, 740]]) {
    for (const path of ['/treino/jogar', '/treino/rapido', '/treino/erros/jogar', `/lessons/${PAWN}?primeira=1`]) {
      const page = await open(path, { viewport: { width, height } })
      const found = await page.evaluate(() => {
        const visible = [...document.querySelectorAll('button[aria-pressed]')].filter((b) => /^sons/i.test(b.getAttribute('aria-label') ?? '') && b.getClientRects().length)
        return { boxes: visible.map((b) => b.getBoundingClientRect()).map((r) => [r.width, r.height, Math.round(r.top)]), sideways: document.scrollingElement.scrollWidth > innerWidth, scrolls: document.scrollingElement.scrollHeight > innerHeight }
      })
      const name = `${path.split('?')[0].replace(PAWN, 'O peão')} ${width}x${height}`
      report(found.boxes.length === 1 && found.boxes[0][0] === 40 && found.boxes[0][1] === 40 && found.boxes[0][2] < height / 2, `${name}: um botão de som de 40 px, no alto`, JSON.stringify(found.boxes))
      report(!found.sideways && (width < 1280 || !found.scrolls), `${name}: a página não rola ${width < 1280 ? 'de lado' : ''}`)
      if (OUT) await page.screenshot({ path: `${OUT}/som${path.split('?')[0].replace(PAWN, 'primeira').replace(/\//g, '-')}-${width}.png` })
      await page.context().close()
    }
  }

  // The day's goal is celebrated once. The first lessons of a new account add up to it.
  {
    const texts = []
    for (const [id, line] of [[PAWN, ['d2d4', 'd4d5', 'd5e6']], [QUEEN, ['d1g4', 'g4b4']]]) {
      for (let round = 0; round < 2; round++) {
        const page = await open(`/lessons/${id}`)
        await toPractice(page)
        for (const move of line) {
          await play(page, move)
          await page.waitForTimeout(1300)
        }
        await page.waitForTimeout(2500)
        texts.push(await page.evaluate(() => (document.querySelector('[aria-labelledby=chapter-closing]')?.textContent ?? 'sem fim').match(/Meta do dia( batida!)?|sem fim/)?.[0] ?? 'nada'))
        if (OUT) await page.screenshot({ path: `${OUT}/fim-${texts.length}.png` })
        await page.context().close()
      }
    }
    const reached = texts.indexOf('Meta do dia batida!')
    report(reached >= 0 && reached < texts.length - 1 && texts.slice(reached + 1).every((text) => text === 'nada'), 'meta do dia: comemorada só na lição que a bate', texts.join(' | '))
  }

  // Three strikes end the quick puzzles with one closing sound.
  {
    const page = await open('/treino/rapido')
    await page.getByRole('button', { name: /começar/i }).first().click()
    for (let tries = 0; tries < 40; tries++) {
      await page.waitForTimeout(1100)
      if (await page.getByRole('button', { name: /de novo|outra vez|jogar de novo/i }).count()) break
      await playAnything(page)
    }
    await page.waitForTimeout(1500)
    const { sounds } = await take(page)
    report(count(sounds, 'game-end') === 1 && sounds.at(-1) === 'game-end', 'puzzles rápidos: um fecho no fim da rodada', sounds.slice(-6).join(' '))
    if (OUT) await page.screenshot({ path: `${OUT}/rapidos-fim.png` })
    await page.context().close()
  }

  await browser.close()
  console.log(failures === 0 ? 'tudo certo' : `${failures} falha(s)`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
