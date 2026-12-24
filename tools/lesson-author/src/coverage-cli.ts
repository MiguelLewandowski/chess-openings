import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { bookOf, contradictions, openingMoves, readCourse, repertoireCourse } from './course'
import { bandStats, coverageOf, holeLine, openHoles, percent, readWaivers, REPORT_BANDS, TARGET_BUCKET, type Coverage } from './coverage'
import { formatLine, moveLabel } from './chess/notation'
import { readRepertoireText } from './pgn/lines'
import { createExplorer, resolveUserPath, waiversPath } from './setup'

const HELP = `
Mede até onde um curso acompanha o aluno em partidas de verdade (explorer da Lichess).

Uso:
  pnpm lessons:coverage <arquivo.pgn>    um curso pronto
  pnpm lessons:coverage <arquivo.txt>    um repertório, antes de virar lições

Mostra, por faixa de rating, em quantas partidas o aluno ainda tem resposta do curso nos lances
3, 5, 8, 10 e 12, e quantos lances de livro ele joga por partida. "Treinado" é a linha principal
e os cartões; "escrito" é tudo, com as variantes.

Sai com erro se houver uma resposta do adversário em 1% ou mais das partidas sem lance do curso,
ou a mesma posição com dois lances. Um buraco deixado de propósito vai em
<arquivo>.dispensas.txt, um por linha, com o motivo:

  1.d4 g6: o mesmo esquema serve, e a lição 1 já diz isso

Precisa de LICHESS_TOKEN.
`

const MOVES = [3, 5, 8, 10, 12]
const RARE_REACH = 0.001
const HOLES_SHOWN = 20

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { help: { type: 'boolean', default: false } } })
  if (values.help || positionals.length !== 1) {
    console.log(HELP)
    return values.help ? 0 : 1
  }
  const file = resolveUserPath(positionals[0])
  const text = await readFile(file, 'utf8')
  const course = file.toLowerCase().endsWith('.txt') ? repertoireCourse(readRepertoireText(text)) : readCourse(text)
  const opening = openingMoves(course)
  if (!opening) throw new Error('este curso não começa da posição inicial: a cobertura só mede aberturas')
  const waived = readWaivers(await readFile(waiversPath(file), 'utf8').catch(() => ''))
  const start = opening[opening.length - 1].fenAfter
  const explorers = new Map(REPORT_BANDS.map(({ bucket }) => [bucket, createExplorer(console.error, [bucket])]))
  const target = explorers.get(TARGET_BUCKET)!
  if (!target.available) throw new Error('Defina LICHESS_TOKEN: a cobertura vem das partidas da Lichess.')

  console.log(`${course.name}: ${course.lessons.length} lições, a partir de ${formatLine(opening[0].fenBefore, opening.map((n) => n.san))}`)
  let written: Coverage | null = null
  for (const which of ['trained', 'written'] as const) {
    const book = bookOf(course, which)
    console.log(`\n${which === 'trained' ? 'Treinado' : 'Escrito'} (${book.size} decisões)`)
    console.log(`  ${'faixa'.padEnd(10)}${MOVES.map((m) => `L${m}`.padStart(8)).join('')}  lances por partida`)
    for (const { label, bucket } of REPORT_BANDS) {
      const coverage = await coverageOf(book, start, course.student, bandStats(explorers.get(bucket)!, target))
      if (which === 'written' && bucket === TARGET_BUCKET) written = coverage
      console.log(`  ${label.padEnd(10)}${MOVES.map((m) => percent(coverage.atMove.get(m) ?? 0).padStart(8)).join('')}  ${coverage.movesPerGame.toFixed(2)}`)
    }
  }

  const band = REPORT_BANDS.find((b) => b.bucket === TARGET_BUCKET)!.label
  console.log(`\nLição a lição, treinado, ${band} (acumulado)`)
  for (const lesson of course.lessons) {
    const coverage = await coverageOf(bookOf(course, 'trained', lesson.number), start, course.student, bandStats(target, target))
    const at = (m: number) => `L${m} ${percent(coverage.atMove.get(m) ?? 0).padStart(6)}`
    console.log(`  ${String(lesson.number).padStart(2)}. ${at(3)}  ${at(5)}  ${at(8)}  ${coverage.movesPerGame.toFixed(2)}  ${lesson.title}`)
  }

  const { holes, reach } = written!
  console.log(`\nMaiores buracos, ${band}`)
  for (const hole of holes.slice(0, HOLES_SHOWN)) console.log(`  ${percent(hole.reach).padStart(6)}  ${holeLine(opening, hole)}`)

  const trained = bookOf(course, 'trained')
  const rare = [...trained.keys()].filter((key) => (reach.get(key) ?? 0) < RARE_REACH).length
  console.log(`\nDecisões treinadas que aparecem em menos de 1 a cada 1.000 partidas: ${rare} de ${trained.size}`)

  const open = openHoles(holes, waived)
  const clashes = contradictions(course).filter((c) => c.taught.graded)
  for (const { asked, taught } of clashes) {
    const name = ({ where, node }: typeof asked) => `${where}: ${moveLabel(node.moveNumber, node.color, node.san)}`
    console.log(`Contradição: ${name(asked)}; ${name(taught)}`)
  }
  console.log(`\n${open.length} buraco(s) de 1% ou mais sem dispensa, ${clashes.length} contradição(ões).`)
  return open.length > 0 || clashes.length > 0 ? 1 : 0
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? `Erro: ${error.message}` : error)
    process.exit(1)
  })
