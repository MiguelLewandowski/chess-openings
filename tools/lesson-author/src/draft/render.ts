import { formatLine } from '../chess/notation'
import { STARTING_FEN, type Color } from '../chess/types'
import { percent } from '../coverage'
import type { KingSafety, LineEnd, StopReason } from './build'
import type { DraftChapter } from './chapters'

export interface RenderInput {
  name: string
  student: Color
  ratings: string // the explorer range the draft was built for, e.g. "1200-1400"
  chapters: DraftChapter[]
  settings: string[] // how it was generated, as comment lines
}

// Writes the draft in the repertoire .txt format that `lessons:generate` reads
// (see pgn/lines.ts). Everything that is not a move goes in // comments, which the reader
// ignores, so the file can be edited and fed straight to the generator.
export function renderRepertoire({ name, student, ratings, chapters, settings }: RenderInput): string {
  const out: string[] = [
    `# ${name}`,
    `cor: ${student === 'w' ? 'brancas' : 'pretas'}`,
    `faixa: ${ratings}`,
    '',
    '// Rascunho gerado por lessons:draft — lances do adversário pelo que se joga na faixa de',
    '// rating abaixo; nossos lances pela engine (preferindo os dos mestres) ou pelo repertório base.',
    ...settings.map((s) => `// ${s}`),
    '// Revise antes de gerar as lições: corte linhas, troque lances, renomeie capítulos.',
  ]

  for (const chapter of chapters) {
    out.push('', `## ${chapter.title}`)
    if (chapter.quickStart) out.push('modulo: começo rápido')
    out.push(`// ${percent(chapter.reach)} das partidas passam por aqui; ${chapter.decisions} decisão(ões) nova(s)`)
    for (const line of chapter.lines) {
      if (line.end) out.push(`// ${endNote(line.end)}`)
      if (line.note) out.push(`// ${line.note}`)
      out.push(formatLine(STARTING_FEN, line.sans))
    }
  }
  return out.join('\n') + '\n'
}

const REASONS: Record<StopReason, string> = {
  ready: 'para com a posição resolvida',
  material: 'para com o material ganho e seguro',
  mate: 'termina em mate',
  ceiling: 'para no teto de lances',
  'no-games': 'para onde acabam as partidas',
}

const KINGS: Record<KingSafety, string> = {
  castled: 'roque feito',
  free: 'roque livre',
  center: 'rei ainda sem roque',
}

function endNote({ reason, king, nextMoveErrorRate }: LineEnd): string {
  const parts = [`principal: ${REASONS[reason]}`, KINGS[king]]
  if (nextMoveErrorRate !== null) parts.push(`${percent(nextMoveErrorRate)} erram no lance seguinte`)
  return parts.join(', ')
}
