// Records the real tablebase answers the tests need (src/__tests__/fixtures/tablebase.json), so
// they run offline. Re-run after changing a lesson the tests walk through:
//   pnpm --filter @chess-openings/lesson-author exec tsx src/livro/record-fixture.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fetchWithBackoff, sleep } from '../sources/engine'
import { walkLesson } from '../tutorial/check'
import { FUNDAMENTOS } from '../tutorial/fundamentos'
import { parseBook } from './schema'

const book = parseBook(JSON.parse(readFileSync(new URL('../../livros/finais-essenciais.json', import.meta.url), 'utf8')))
const lessons = [...book.lessons, ...FUNDAMENTOS.lessons.filter((l) => ['A regra do quadrado', 'Rei e peão: a oposição'].includes(l.title))]

const fens = new Set<string>()
for (const lesson of lessons) {
  const { moves } = walkLesson(lesson)
  if (lesson.practice.opening) fens.add(lesson.practice.fen)
  for (const move of moves) fens.add(move.fenBefore)
}

const answers: Record<string, unknown> = {}
for (const fen of [...fens].sort()) {
  await sleep(300)
  const response = await fetchWithBackoff(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`)
  if (!response?.ok) throw new Error(`sem resposta da tablebase para ${fen}`)
  answers[fen] = await response.json()
}
const target = fileURLToPath(new URL('../__tests__/fixtures/tablebase.json', import.meta.url))
writeFileSync(target, JSON.stringify(answers, null, 1) + '\n')
console.log(`${fens.size} posições → ${target}`)
