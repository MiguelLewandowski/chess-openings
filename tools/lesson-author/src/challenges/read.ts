import { CHALLENGE_KINDS } from '@chess-openings/domain'
import { z } from 'zod'

// The challenges a designer wrote, before they become a PGN: a JSON list, with the fields in
// Portuguese or with the names the app keeps them by (Exercise.challenges).

const ALIASES: Record<string, string> = {
  kind: 'tipo', ask: 'pede', rule: 'regra', accept: 'aceita', squares: 'aceita', after: 'acerto', misses: 'erros',
  move: 'lance', choices: 'opcoes', goal: 'meta', limit: 'limite', side: 'vez', lesson: 'licao', order: 'ordem', defensor: 'rival', guided: 'guiado',
}

const label = z.union([z.string(), z.number()]).transform(String)
const phrase = z.string().nullish().transform((text) => text?.trim() ?? '')

const entrySchema = z.object({
  id: label.optional(),
  licao: label.optional(),
  ordem: label.optional(),
  fen: z.string().min(1),
  vez: z.string().nullish(),
  tipo: z.enum(CHALLENGE_KINDS),
  pede: z.string().trim().min(1),
  regra: z.string().trim().nullish(),
  // "mate", "Ra8#, Rd8#" or ["Ra8#", "Rd8#"]; the commas of "to:e4,e5" are part of the rule.
  aceita: z.union([z.string().transform((text) => (text.includes(':') ? [text] : text.split(','))), z.array(z.string())]).nullish(),
  lance: z.string().trim().nullish(),
  resposta: z.string().nullish(),
  opcoes: z.union([z.string().transform((list) => list.split(',')), z.array(z.string())]).nullish(),
  meta: z.string().nullish(),
  limite: z.coerce.number().nullish(),
  rival: z.string().nullish(),
  // The arrow before every move, from the first one.
  guiado: z.boolean().nullish(),
  fala: phrase,
  acerto: phrase,
  // Some write an empty list where there is no known mistake.
  erros: z.union([z.record(z.string(), z.string()), z.array(z.never()).transform((): Record<string, string> => ({}))]).nullish(),
  // Drawn with the question, as the PGN writes them: "Gg8" and "Ga1a8".
  casas: z.array(z.string().regex(/^[GRYB][a-h][1-8]$/, 'use a cor e a casa, como "Gg8"')).nullish(),
  setas: z.array(z.string().regex(/^[GRYB]([a-h][1-8]){2}$/, 'use a cor e as duas casas, como "Ga1a8"')).nullish(),
})

// The letters the moves of a file are written with; null when they do not tell.
export type Notation = 'pt' | 'en' | null

export type ChallengeEntry = z.infer<typeof entrySchema> & { where: string; unknown: string[]; notation: Notation }

// Written for the people who read the file, not for the check.
const NOTES = new Set(['fonte', 'marcas', 'marks', 'nota', 'titulo', 'dica'])

export function readChallenges(raw: unknown): ChallengeEntry[] {
  const list = Array.isArray(raw) ? raw : z.object({ desafios: z.array(z.unknown()) }).parse(raw).desafios
  const problems: string[] = []
  const entries = list.map((item, i): ChallengeEntry | null => {
    const known = Object.fromEntries(Object.entries(z.record(z.string(), z.unknown()).parse(item)).map(([key, value]) => [ALIASES[key] ?? key, value]))
    const where = `${known.licao ? `lição ${String(known.licao)}, ` : ''}desafio ${String(known.ordem ?? i + 1)}${known.id ? ` (${String(known.id)})` : ''}`
    const parsed = entrySchema.safeParse(known)
    if (!parsed.success) {
      problems.push(...parsed.error.issues.map((issue) => `${where}: ${issue.path.join('.')}: ${issue.message}`))
      return null
    }
    return { ...parsed.data, where, notation: null, unknown: Object.keys(known).filter((key) => !(key in entrySchema.shape) && !NOTES.has(key)) }
  })
  if (problems.length > 0) throw new Error(`Arquivo de desafios inválido:\n${problems.join('\n')}`)
  const read = entries.filter((entry) => entry !== null)
  const notation = notationOf(read)
  return read.map((entry) => ({ ...entry, notation }))
}

// R is the king in Portuguese and the rook in English: only the other letters tell them apart.
function notationOf(entries: ChallengeEntry[]): Notation {
  const moves = entries.flatMap((entry) => [entry.lance ?? '', ...(entry.tipo === 'move' ? [...(entry.aceita ?? []), ...Object.keys(entry.erros ?? {})] : [])])
  const pt = moves.some((move) => /^\s*[TDC]|=[TDC]/.test(move))
  const en = moves.some((move) => /^\s*[KQN]|=[QRN]/.test(move))
  return pt === en ? null : pt ? 'pt' : 'en'
}
