import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import Anthropic from '@anthropic-ai/sdk'
import { DEFAULT_CARDS, positionHomes, type CardSource } from './cards'
import { bookOf, openingMoves, repertoireCourse } from './course'
import { coverageOf } from './coverage'
import { DEFAULT_ENRICH, Enricher } from './enrich'
import { UsageTracker, type Effort } from './author/claude'
import { processChapterWithAgent, renderAuthorInstructions, renderReviewerInstructions, type AgentStatus } from './agent'
import { processChapter, type ChapterReport } from './pipeline'
import { readRepertoireText } from './pgn/lines'
import { localizeCardTitle, localizeNotation, type Language } from './chess/notation'
import { LEVELS, renderTeaching } from './author/teaching'
import { loadPgnSource, readChapters } from './pgn/read'
import { writePgn, type ChapterOutput } from './pgn/write'
import { renderReport } from './report'
import type { Chapter } from './chess/types'
import type { Engine } from './sources/engine'
import { DEFAULT_RATING_RANGE, ratingBuckets, type LichessExplorer } from './sources/explorer'
import { createEngine, createExplorer, packageDir, repoRoot, userCwd } from './setup'

const HELP = `
Gera o rascunho anotado de um repertório a partir de um estudo da Lichess.

Uso:
  pnpm lessons:generate --source <url-do-estudo | arquivo.pgn | repertorio.txt> [opções]

Opções:
  --out <arquivo.pgn>       onde gravar o PGN (padrão: out/lesson-author/<nome>.pgn)
  --chapters 1,3            só estes capítulos (1 = primeiro)
  --model <id>              modelo que escreve (padrão: claude-opus-5)
  --review-model <id>       modelo da revisão independente (padrão: o mesmo)
  --effort <nível>          low | medium | high | xhigh | max (padrão: high)
  --fix-rounds <n>          rodadas de correção com o verificador (padrão: 2)
  --no-review               pula a revisão independente
  --review-fix-rounds <n>   vezes que a revisão volta para correção antes da revisão final (padrão: 1)
  --max-critical <n>        cartões de posição crítica por capítulo (padrão: 2)
  --max-traps <n>           cartões de armadilha por capítulo (padrão: 2)
  --stockfish <caminho>     executável do Stockfish (ou STOCKFISH_PATH)
  --depth <n>               profundidade do Stockfish (padrão: 20)
  --rating <de-até>         faixa dos jogadores nas estatísticas (padrão: a "faixa" do .txt, senão ${DEFAULT_RATING_RANGE})
  (nível, faixa, idioma e temas vêm do cabeçalho do .txt: "nivel: 1-5", "idioma: pt|en|es",
   "temas: <slug>" de tools/lesson-author/temas/; o nível define os cartões por padrão)
  --style <arquivo.md>      exemplos de estilo (padrão: tools/lesson-author/style/exemplos.md)
  --dry-run                 faz tudo menos chamar a IA: dossiês, cartões e estimativa de custo
  --agente <pasta>          sem API da Anthropic: grava o dossiê de cada capítulo na pasta,
                            lê a anotação que um agente do Claude Code escreveu ao lado
                            (capNN.anotacao.json), confere com o verificador e monta o PGN.
                            Rode de novo depois de cada rodada do agente.

Variáveis de ambiente: ANTHROPIC_API_KEY, LICHESS_TOKEN (explorer), STOCKFISH_PATH.
`

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      source: { type: 'string' },
      out: { type: 'string' },
      chapters: { type: 'string' },
      model: { type: 'string', default: 'claude-opus-5' },
      'review-model': { type: 'string' },
      effort: { type: 'string', default: 'high' },
      'fix-rounds': { type: 'string', default: '2' },
      'no-review': { type: 'boolean', default: false },
      'review-fix-rounds': { type: 'string', default: '1' },
      'max-critical': { type: 'string' },
      'max-traps': { type: 'string' },
      stockfish: { type: 'string' },
      depth: { type: 'string', default: '20' },
      rating: { type: 'string' },
      style: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      agente: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })

  if (values.help || !values.source) {
    console.log(HELP)
    process.exit(values.help ? 0 : 1)
  }

  const log = (message: string) => console.error(message)
  const agentDir = values.agente ? path.resolve(userCwd, values.agente) : null
  const dryRun = values['dry-run'] || agentDir !== null
  if (!dryRun && !process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    throw new Error('Defina ANTHROPIC_API_KEY (ou rode com --dry-run para simular sem IA).')
  }

  const lichessToken = process.env.LICHESS_TOKEN
  const engine = createEngine({ stockfish: values.stockfish, depth: Number(values.depth), log })
  const source = /lichess\.org/.test(values.source) ? values.source : path.resolve(userCwd, values.source)
  log(`Lendo ${source}...`)
  // A .txt is a repertoire typed as plain lines (see pgn/lines.ts); anything else is PGN.
  const repertoire = source.toLowerCase().endsWith('.txt') ? readRepertoireText(await readFile(source, 'utf8')) : null
  const allChapters = repertoire ? repertoire.chapters : readChapters(await loadPgnSource(source, lichessToken))
  // The numbers the comments and cards quote must be about the players the course is for.
  const explorer = createExplorer(log, ratingBuckets(values.rating ?? repertoire?.ratings ?? DEFAULT_RATING_RANGE))
  const language: Language = repertoire?.language ?? 'pt'
  const level = repertoire?.level
  const themesText = repertoire?.themes
    ? await readFile(path.join(packageDir, 'temas', `${repertoire.themes}.md`), 'utf8')
    : ''
  const teaching = renderTeaching({ level, language, themesText })
  if (teaching) log(`Nível ${level ?? '-'}, idioma ${language}, temas ${repertoire?.themes ?? '-'}`)
  const wanted = values.chapters?.split(',').map((n) => Number(n.trim()) - 1)
  const chapters = wanted ? allChapters.filter((c) => wanted.includes(c.index)) : allChapters
  if (chapters.length === 0) throw new Error('Nenhum capítulo encontrado.')

  const stylePath = values.style ? path.resolve(userCwd, values.style) : path.join(packageDir, 'style', 'exemplos.md')
  const styleExamples = await readFile(stylePath, 'utf8').catch(() => '')

  const usage = new UsageTracker()
  const deps = {
    enricher: new Enricher(engine, explorer, DEFAULT_ENRICH),
    engine,
    cardSource: explorer.available ? await cardSourceOf(allChapters, engine, explorer) : null,
    claude: dryRun
      ? null
      : {
          client: new Anthropic(),
          config: { model: values.model, reviewModel: values['review-model'] ?? values.model, effort: values.effort as Effort },
          usage,
        },
    styleExamples,
    teaching,
    // A level sets how many cards a lesson gets, unless the command line says otherwise.
    cardOptions: {
      ...DEFAULT_CARDS,
      maxCritical: Number(values['max-critical'] ?? (level ? LEVELS[level].maxCritical : DEFAULT_CARDS.maxCritical)),
      maxTraps: Number(values['max-traps'] ?? (level ? LEVELS[level].maxTraps : DEFAULT_CARDS.maxTraps)),
    },
    fixRounds: Number(values['fix-rounds']),
    review: !values['no-review'],
    reviewFixRounds: Number(values['review-fix-rounds']),
    log,
  }

  const baseName = slug(chapters[0].studyName ?? (chapters[0].title.split(':')[0] || 'estudo'))
  const outPath = values.out
    ? path.resolve(userCwd, values.out)
    : agentDir
      ? path.join(agentDir, `${baseName}.pgn`)
      : path.join(repoRoot, 'out', 'lesson-author', `${baseName}.pgn`)
  await mkdir(path.dirname(outPath), { recursive: true })
  if (agentDir) {
    await mkdir(agentDir, { recursive: true })
    await writeFile(path.join(agentDir, 'INSTRUCOES-AUTOR.md'), renderAuthorInstructions(styleExamples, teaching))
    await writeFile(path.join(agentDir, 'INSTRUCOES-REVISOR.md'), renderReviewerInstructions(teaching))
  }
  const statuses: AgentStatus[] = []

  const outputs: ChapterOutput[] = []
  const reports: ChapterReport[] = []
  const dossiers: Record<string, unknown> = {}
  try {
    for (const chapter of chapters) {
      let result
      if (agentDir) {
        const done = await processChapterWithAgent(chapter, deps, agentDir)
        statuses.push(done.status)
        result = done.result
      } else {
        result = await processChapter(chapter, deps)
      }
      outputs.push(...result.outputs)
      reports.push(result.report)
      dossiers[chapter.title] = JSON.parse(result.dossier)
      // Saved after every chapter: if a later one fails (e.g. out of API credits), what was
      // already paid for is kept.
      await writeFile(outPath, writePgn(outputs.map((o) => localizeOutput(o, language))))
    }
  } finally {
    await engine.close()
  }
  const reportPath = outPath.replace(/\.pgn$/, '.relatorio.md')
  await writeFile(
    reportPath,
    renderReport({
      source,
      output: outPath,
      model: agentDir ? 'agente do Claude Code (sem API)' : dryRun ? null : values.model,
      engine: engine.name,
      explorer: explorer.available,
      chapters: reports,
      usage: dryRun ? null : usage,
    }),
  )
  const dossierPath = outPath.replace(/\.pgn$/, '.dossie.json')
  await writeFile(dossierPath, JSON.stringify(dossiers, null, 1))

  if (agentDir) {
    await writeFile(path.join(agentDir, 'estado.json'), JSON.stringify(statuses.map(({ issues, ...s }) => ({ ...s, issues: issues.length })), null, 1))
    log('\nCapítulos (modo agente):')
    for (const s of statuses) {
      const extra = s.state === 'com-problemas' ? ` (${s.issues.length})` : s.state === 'revisao-com-erros' ? ` (${s.reviewErrors})` : ''
      log(`  ${s.file}  ${s.state}${extra}  ${s.title}`)
    }
    const ready = statuses.filter((s) => s.state === 'pronto').length
    log(`${ready}/${statuses.length} prontos. Detalhes em ${path.join(agentDir, 'capNN.problemas.md')}`)
  }
  log(`\nPGN: ${outPath}\nRelatório: ${reportPath}\nDossiê (o que a IA recebe): ${dossierPath}`)
}

// Always from the whole course, even when only some chapters are being generated: how often a
// position comes up, and which lesson may drill it, does not depend on what this run writes.
async function cardSourceOf(chapters: Chapter[], engine: Engine, explorer: LichessExplorer): Promise<CardSource> {
  const course = repertoireCourse({ studyName: undefined, chapters })
  const opening = openingMoves(course)
  const start = opening?.[opening.length - 1]
  const coverage = start && (await coverageOf(bookOf(course, 'written'), start.fenAfter, course.student, (fen) => explorer.query(fen, 'amateurs')))
  return { engine, explorer, players: explorer.ratings, reach: coverage?.reach ?? new Map(), homes: positionHomes(chapters) }
}

// Authors write moves in Portuguese notation (that is what the verifier reads); an English or
// Spanish course gets the piece letters swapped only here, on the way to the PGN.
function localizeOutput(output: ChapterOutput, language: Language): ChapterOutput {
  if (language === 'pt') return output
  const local = (text: string | undefined) => (text === undefined ? undefined : localizeNotation(text, language))
  return {
    ...output,
    title: localizeCardTitle(output.title, language),
    language,
    notes: new Map([...output.notes].map(([id, note]) => [id, { ...note, text: localizeNotation(note.text, language) }])),
    preComment: local(output.preComment),
    // "Plano:" is added by buildOutputs; Spanish and English both say "Plan:".
    trailingComment: local(output.trailingComment)?.replace(/^Plano:/, 'Plan:'),
  }
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? `Erro: ${error.message}` : error)
  process.exit(1)
})
