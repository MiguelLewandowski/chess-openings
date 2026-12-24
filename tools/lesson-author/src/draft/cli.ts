import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { positionKey } from '@chess-openings/domain'
import type { Color } from '../chess/types'
import { playLine, readRepertoireText } from '../pgn/lines'
import { sanFromPt } from '../chess/notation'
import { bookOf, contradictions, openingMoves, repertoireCourse } from '../course'
import { bandStats, coverageTable, holeLine, openHoles, percent, REPORT_BANDS } from '../coverage'
import { DEFAULT_RATING_RANGE, ratingBuckets, type LichessExplorer } from '../sources/explorer'
import { cache, createEngine, createExplorer, packageDir, resolveUserPath } from '../setup'
import { readBase } from './base'
import { DEFAULT_DRAFT, RepertoireBuilder } from './build'
import { planChapters, type DraftChapter } from './chapters'
import { loadOpeningNames } from './names'
import { renderRepertoire } from './render'

const HELP = `
Gera o rascunho de um repertório (.txt) a partir de dados: o que se joga de verdade na
faixa de rating escolhida (explorer da Lichess) e a engine para os nossos lances. Você diz
quantas decisões o aluno vai aprender; o programa responde primeiro às posições que mais
aparecem, somando as ordens de lances. Nenhuma IA escolhe lances.

Uso:
  pnpm lessons:draft --inicio "1.e4 e5 2.Bc4" --cor brancas --nome "Abertura do Bispo" [opções]

Opções:
  --inicio <lances>        lances que definem a abertura (obrigatório)
  --cor brancas|pretas     lado do aluno (padrão: quem joga o último lance de --inicio)
  --nome <texto>           nome da abertura (padrão: o próprio --inicio)
  --licoes <n>             quantos capítulos (lições) buscar (padrão: 14)
  --rating <de-até>        faixa dos adversários no explorer (padrão: ${DEFAULT_RATING_RANGE})
  --orcamento <n>          quantas decisões o aluno vai aprender (padrão: ${DEFAULT_DRAFT.budget})
  --base <arquivo.txt>     repertório já aprovado: os nossos lances dele têm prioridade
  --esquema <lances>       lances do esquema, em ordem de preferência ("Bf4 e3 Cf3 Bd3"): valem
                           fora da base enquanto não custarem caro
  --esquema-cp <n>         quanto o esquema pode custar, em centésimos de peão (padrão: ${DEFAULT_DRAFT.systemToleranceCp})
  --min-alcance <0-1>      ignora posições que menos desta fração das partidas alcançam (padrão: ${DEFAULT_DRAFT.minReach})
  --ate-lance <n>          teto da linha principal; quem para é a posição (padrão: ${DEFAULT_DRAFT.maxPlies / 2})
  --erro-cp <n>            quanto (em centésimos de peão) um lance do adversário precisa perder
                           para virar linha de punição (padrão: 100 = um peão)
  --estilo <estilo>        solido: entre os lances quase tão bons quanto o melhor, o mais
                           jogado por mestres. tatico: o que mais faz os adversários da faixa
                           errarem de verdade (dados do explorer + engine), com bônus para
                           xeques e capturas. equilibrado: o dos mestres, trocado pelo tático
                           só quando o ganho passa de --ganho-minimo-cp (padrão: solido)
  --ganho-minimo-cp <n>    no estilo equilibrado, quanto a mais (em centésimos de peão de
                           perda média do adversário) o lance tático precisa render para
                           substituir o dos mestres (padrão: 40)
  --tolerancia-cp <n>      quanto o nosso lance pode ser pior que o melhor da engine
                           (padrão: 30; no estilo tático, 50)
  --stockfish <caminho>    executável do Stockfish (ou STOCKFISH_PATH)
  --depth <n>              profundidade do Stockfish (padrão: 18)
  --out <arquivo.txt>      onde gravar (padrão: tools/lesson-author/repertorios/<nome>.txt)

Precisa de LICHESS_TOKEN (o explorer exige token). Stockfish local é muito recomendado.
`

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      inicio: { type: 'string' },
      cor: { type: 'string' },
      nome: { type: 'string' },
      licoes: { type: 'string', default: '14' },
      rating: { type: 'string', default: DEFAULT_RATING_RANGE },
      base: { type: 'string' },
      orcamento: { type: 'string', default: String(DEFAULT_DRAFT.budget) },
      esquema: { type: 'string', default: '' },
      'esquema-cp': { type: 'string', default: String(DEFAULT_DRAFT.systemToleranceCp) },
      'ate-lance': { type: 'string', default: String(DEFAULT_DRAFT.maxPlies / 2) },
      'min-alcance': { type: 'string', default: String(DEFAULT_DRAFT.minReach) },
      'erro-cp': { type: 'string', default: String(DEFAULT_DRAFT.mistakeCp) },
      estilo: { type: 'string', default: 'solido' },
      'tolerancia-cp': { type: 'string' },
      'ganho-minimo-cp': { type: 'string', default: String(DEFAULT_DRAFT.minTacticalGainCp) },
      stockfish: { type: 'string' },
      depth: { type: 'string', default: '18' },
      out: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || !values.inicio) {
    console.log(HELP)
    process.exit(values.help ? 0 : 1)
  }

  const log = (message: string) => console.error(message)
  if (!process.env.LICHESS_TOKEN) throw new Error('Defina LICHESS_TOKEN: sem o explorer não há como saber o que se joga.')

  const start = parseStart(values.inicio)
  const student: Color = values.cor ? parseColor(values.cor) : start.lastColor
  const name = values.nome ?? values.inicio
  const base = values.base ? readBase(await readFile(resolveUserPath(values.base), 'utf8'), student) : new Map<string, string>()

  const engine = createEngine({ stockfish: values.stockfish, depth: Number(values.depth), log })
  const explorer = remembered(createExplorer(log, ratingBuckets(values.rating)))
  const style = parseStyle(values.estilo)
  const options = {
    ...DEFAULT_DRAFT,
    style,
    budget: Number(values.orcamento),
    system: values.esquema.split(/\s+/).filter(Boolean).map(sanFromPt),
    systemToleranceCp: Number(values['esquema-cp']),
    minTacticalGainCp: Number(values['ganho-minimo-cp']),
    toleranceCp: Number(values['tolerancia-cp'] ?? (style === 'tactical' ? 50 : DEFAULT_DRAFT.toleranceCp)),
    maxPlies: Number(values['ate-lance']) * 2,
    minReach: Number(values['min-alcance']),
    mistakeCp: Number(values['erro-cp']),
  }

  log(`Montando o repertório de ${name} (${student === 'w' ? 'brancas' : 'pretas'}), adversários de ${explorer.ratings}...`)
  const builder = new RepertoireBuilder(engine, explorer, student, base, options, (answered) => {
    if (answered % 10 === 0) log(`  decisões escolhidas: ${answered} de ${options.budget}`)
  })
  let chapters: DraftChapter[]
  try {
    const roots = await builder.build(start.sans)
    // No answer past the defining moves means the explorer gave none (service down, rate limit,
    // bad token): fail instead of writing an "empty" repertoire that looks valid.
    if (builder.book.size === 0) {
      throw new Error(
        'O explorer da Lichess não devolveu partidas depois dos lances iniciais. Confira se ' +
          'explorer.lichess.ovh responde e o LICHESS_TOKEN, e rode de novo (falhas não ficam no cache).',
      )
    }
    log('  completando as linhas principais e ordenando as lições...')
    chapters = await planChapters(roots, start.sans.length, {
      lessons: Number(values.licoes),
      student,
      system: options.system,
      names: await loadOpeningNames(cache),
      players: explorer.ratings,
      finish: (line, showCastling) => builder.finish(line, showCastling),
      settle: (line) => builder.settle(line),
      stats: (fen) => explorer.query(fen, 'amateurs'),
    })
  } finally {
    await engine.close()
  }

  const settings = [
    `início: ${values.inicio} | adversários: ${explorer.ratings} (Lichess, blitz/rápidas/clássicas)`,
    `orçamento de ${options.budget} decisões, a posição mais frequente primeiro; linhas principais até o aluno poder jogar sozinho (teto no lance ${values['ate-lance']})`,
    style === 'tactical'
      ? `estilo tático: nosso lance é o que mais faz os adversários errarem, até ${options.toleranceCp} centésimos pior que o melhor`
      : style === 'balanced'
        ? `estilo equilibrado: nosso lance é o dos mestres, trocado pelo tático quando rende ${options.minTacticalGainCp} centésimos a mais de erro do adversário (até ${options.toleranceCp} pior que o melhor)`
        : `estilo sólido: nosso lance é o mais jogado por mestres, até ${options.toleranceCp} centésimos pior que o melhor`,
    base.size > 0 ? `base: ${path.basename(values.base!)} (${base.size} posições com lance nosso definido)` : 'sem repertório base',
    options.system.length > 0 ? `esquema: ${values.esquema} (até ${options.systemToleranceCp} centésimos pior que o melhor)` : 'sem esquema',
    `gerado em ${new Date().toISOString().slice(0, 10)}`,
  ]
  const render = (summary: string[]) => renderRepertoire({ name, student, ratings: values.rating, chapters, settings: [...settings, ...summary] })

  // Read back with the generator's own reader: a draft it cannot read fails here, and the
  // numbers are about what was written, not about what was meant.
  const course = repertoireCourse(readRepertoireText(render([])))
  const opening = openingMoves(course) ?? []
  log('  medindo a cobertura por faixa...')
  const bands = new Map(REPORT_BANDS.map(({ bucket }) => [bucket, remembered(createExplorer(() => {}, [bucket]))]))
  const startFen = playLine(values.inicio).fen
  const tableOf = (which: 'trained' | 'written') => coverageTable(bookOf(course, which), startFen, student, (bucket) => bandStats(bands.get(bucket)!, explorer))
  const [written, trained] = [await tableOf('written'), await tableOf('trained')]
  const mains = chapters.flatMap((c) => c.lines.flatMap((l) => l.end ?? []))
  const summary = [
    'cobertura (alunos que ainda têm resposta do curso em cada lance), com tudo o que está escrito:',
    ...written.rows.map((row) => `  ${row}`),
    'só com as linhas principais, que são as que o app treina (sem os cartões):',
    ...trained.rows.map((row) => `  ${row}`),
    `linhas principais: ${mains.filter((m) => m.king === 'castled').length} de ${mains.length} com o roque feito, ${mains.filter((m) => m.king === 'free').length} com o roque livre`,
    ...openHoles(written.target.holes, new Set()).map((h) => `sem resposta: ${holeLine(opening, h)} (${percent(h.reach)} das partidas)`),
    ...contradictions(course).map((c) => `duas respostas na mesma posição: ${c.asked.where} e ${c.taught.where}`),
  ]
  const text = render(summary)

  const out = values.out
    ? resolveUserPath(values.out)
    : path.join(packageDir, 'repertorios', `${slug(name)}.txt`)
  await mkdir(path.dirname(out), { recursive: true })
  await writeFile(out, text)

  const lines = chapters.reduce((s, c) => s + c.lines.length, 0)
  const quick = chapters.filter((c) => c.quickStart).length
  log(`\n${chapters.length} capítulos (${quick} de começo rápido), ${lines} linhas, ${bookOf(course, 'written').size} decisões.`)
  for (const line of summary) log(`  ${line}`)
  log(`Rascunho: ${out}`)
}

function parseStart(text: string): { sans: string[]; lastColor: Color } {
  const { sans } = playLine(text)
  if (sans.length === 0) throw new Error('--inicio precisa de pelo menos um lance')
  return { sans, lastColor: sans.length % 2 === 1 ? 'w' : 'b' }
}

function parseStyle(value: string): 'solid' | 'tactical' | 'balanced' {
  const v = value.trim().toLowerCase()
  if (['solido', 'sólido', 'solid'].includes(v)) return 'solid'
  if (['tatico', 'tático', 'tactical'].includes(v)) return 'tactical'
  if (['equilibrado', 'balanced'].includes(v)) return 'balanced'
  throw new Error(`--estilo "${value}" inválido (use solido, equilibrado ou tatico)`)
}

function parseColor(value: string): Color {
  const v = value.trim().toLowerCase()
  if (['brancas', 'white', 'w'].includes(v)) return 'w'
  if (['pretas', 'black', 'b'].includes(v)) return 'b'
  throw new Error(`--cor "${value}" inválida (use brancas ou pretas)`)
}

// The plan asks for the same positions dozens of times while it tries lesson orders.
function remembered(explorer: LichessExplorer): Pick<LichessExplorer, 'query' | 'ratings'> {
  const answers = new Map<string, ReturnType<LichessExplorer['query']>>()
  return {
    ratings: explorer.ratings,
    query: (fen, db) => {
      const key = `${db} ${positionKey(fen)}`
      if (!answers.has(key)) answers.set(key, explorer.query(fen, db))
      return answers.get(key)!
    },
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
