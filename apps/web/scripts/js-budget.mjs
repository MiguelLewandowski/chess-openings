// The ceiling of JavaScript each page may ask for when it opens (gzip, KB), checked in CI right after
// the build, from the numbers Next itself leaves in .next/diagnostics. A phone on a slow network pays
// for every KB before it can answer a tap, and they come back one import at a time, unseen.
//
//   node scripts/js-budget.mjs           compares the last `next build` with js-budget.json
//   node scripts/js-budget.mjs --write   sets the ceilings to that build plus 3%
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const SLACK = 1.03

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const budgetFile = join(web, 'js-budget.json')
const statsFile = join(web, '.next', 'diagnostics', 'route-bundle-stats.json')

if (!existsSync(statsFile)) {
  console.error('Falta o build: rode "pnpm --filter @chess-openings/web build" antes de conferir o teto de JavaScript.')
  process.exit(1)
}

const sizes = new Map()
function gzipSize(file) {
  if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(join(web, file))).length)
  return sizes.get(file)
}

const measured = new Map(
  JSON.parse(readFileSync(statsFile, 'utf8')).map(({ route, firstLoadChunkPaths }) => [
    route,
    firstLoadChunkPaths.reduce((sum, file) => sum + gzipSize(file), 0) / 1024,
  ]),
)
const budget = JSON.parse(readFileSync(budgetFile, 'utf8'))

const gone = Object.keys(budget).filter((route) => !measured.has(route))
if (gone.length > 0) {
  console.error(`Rotas de js-budget.json que não existem mais no build: ${gone.join(', ')}. Tire-as do arquivo ou corrija o nome.`)
  process.exit(1)
}

if (process.argv.includes('--write')) {
  const next = Object.fromEntries(Object.keys(budget).map((route) => [route, Math.ceil(measured.get(route) * SLACK)]))
  writeFileSync(budgetFile, `${JSON.stringify(next, null, 2)}\n`)
  console.log('Tetos gravados em js-budget.json: o build de agora mais 3%.')
  process.exit(0)
}

const over = []
for (const [route, ceiling] of Object.entries(budget)) {
  const size = measured.get(route)
  if (size > ceiling) over.push(route)
  console.log(`${size > ceiling ? 'ACIMA' : '   ok'}  ${size.toFixed(1).padStart(6)} de ${String(ceiling).padStart(3)} KB  ${route}`)
}

if (over.length > 0) {
  console.error(`
Passou do teto de JavaScript: ${over.join(', ')}.

O mais comum é um componente de navegador ter importado algo pesado que só faz falta depois (um
import() no momento do uso resolve), ou uma tela do servidor ter ganhado 'use client'. Se o peso vale
a pena, suba o teto em apps/web/js-budget.json no mesmo PR e diga o motivo na descrição.`)
  process.exit(1)
}
