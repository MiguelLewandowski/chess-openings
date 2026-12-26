// Stores what people play in each position, by rating band, and what each move costs: the table
// `pnpm repertoire:count` made. Public data, tied to no student.
//
//   pnpm repertoire:import <tabela.json> --check
//   pnpm repertoire:import <tabela.json>
//
// Safe to run again: a position already stored is replaced, the others stay.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { RATING_BANDS, parsePositionTable, refuseUnanswered } from '@chess-openings/domain'
import { storePositionTable } from '../src/infrastructure/position-table'
import { PrismaService } from '../src/infrastructure/prisma.service'

const USAGE = `Uso: pnpm repertoire:import <tabela.json> [--check]

  --check   só confere o arquivo, sem banco

Recusa a tabela em que o aluno chega a uma posição sem nenhum lance avaliado, e lista quais são.`

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { check: { type: 'boolean', default: false } } })
  if (positionals.length !== 1) {
    console.log(USAGE)
    process.exit(1)
  }
  const table = parsePositionTable(JSON.parse(readFileSync(resolve(positionals[0]), 'utf8')))
  refuseUnanswered(table)
  const perBand = RATING_BANDS.map((band) => `${band}: ${table.positions.filter((p) => p.band === band).length}`).join(' | ')
  console.log(`Lida em ${table.readAt.slice(0, 10)}. Posições: ${table.positions.length} (${perBand}). Lances avaliados: ${table.answers.length}.`)
  if (values.check) {
    console.log('--check: nada foi gravado.')
    return
  }

  const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null
  console.log(`Banco: ${target ? `${target.hostname}:${target.port}${target.pathname}` : '(DATABASE_URL do .env)'}`)
  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    await storePositionTable(prisma, table)
    console.log(`Gravado. No banco agora: ${await prisma.positionFrequency.count()} posições e ${await prisma.positionAnswer.count()} lances avaliados.`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
