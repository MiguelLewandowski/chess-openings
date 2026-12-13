import { Chess } from 'chess.js'
import {
  GAME_PLATFORMS,
  type CourseDeviation,
  type GamePlatform,
  type OpeningDiagnosis,
  type OpeningStat,
} from '@chess-openings/domain'
import { sanToLanguage } from './notation-words'

export const PLATFORM_LABEL: Record<GamePlatform, string> = { lichess: 'Lichess', chesscom: 'Chess.com' }

type Article = 'a' | 'o'

// The families players meet most, in the names Brazilian books use. Keys are normalized
// (lowercase, no apostrophes or hyphens): Lichess writes "Queen's Gambit", Chess.com "Queens Gambit".
const FAMILY_NAMES: Record<string, [string, Article]> = {
  'sicilian defense': ['Defesa Siciliana', 'a'],
  'french defense': ['Defesa Francesa', 'a'],
  'caro kann defense': ['Defesa Caro-Kann', 'a'],
  'scandinavian defense': ['Defesa Escandinava', 'a'],
  'pirc defense': ['Defesa Pirc', 'a'],
  'modern defense': ['Defesa Moderna', 'a'],
  'alekhine defense': ['Defesa Alekhine', 'a'],
  'alekhines defense': ['Defesa Alekhine', 'a'],
  'owen defense': ['Defesa Owen', 'a'],
  'owens defense': ['Defesa Owen', 'a'],
  'petrovs defense': ['Defesa Petrov', 'a'],
  'russian game': ['Defesa Petrov', 'a'],
  'philidor defense': ['Defesa Philidor', 'a'],
  'dutch defense': ['Defesa Holandesa', 'a'],
  'slav defense': ['Defesa Eslava', 'a'],
  'semi slav defense': ['Defesa Semi-Eslava', 'a'],
  'kings indian defense': ['Defesa Índia do Rei', 'a'],
  'queens indian defense': ['Defesa Índia da Dama', 'a'],
  'queens indian accelerated': ['Defesa Índia da Dama Acelerada', 'a'],
  'nimzo indian defense': ['Defesa Nimzo-Índia', 'a'],
  'indian defense': ['Defesa Índia', 'a'],
  'indian game': ['Defesa Índia', 'a'],
  // The platforms' name for a game they could not classify.
  unknown: ['Abertura sem classificação', 'a'],
  'old indian defense': ['Defesa Índia Antiga', 'a'],
  'grunfeld defense': ['Defesa Grünfeld', 'a'],
  'benoni defense': ['Defesa Benoni', 'a'],
  'budapest defense': ['Defesa Budapeste', 'a'],
  'italian game': ['Abertura Italiana', 'a'],
  'ruy lopez': ['Abertura Espanhola', 'a'],
  'ruy lopez opening': ['Abertura Espanhola', 'a'],
  'scotch game': ['Abertura Escocesa', 'a'],
  'vienna game': ['Abertura Vienense', 'a'],
  'bishops opening': ['Abertura do Bispo', 'a'],
  'english opening': ['Abertura Inglesa', 'a'],
  'reti opening': ['Abertura Réti', 'a'],
  'zukertort opening': ['Abertura Zukertort', 'a'],
  'catalan opening': ['Abertura Catalã', 'a'],
  'polish opening': ['Abertura Polonesa', 'a'],
  'bird opening': ['Abertura Bird', 'a'],
  'hungarian opening': ['Abertura Húngara', 'a'],
  'ponziani opening': ['Abertura Ponziani', 'a'],
  'four knights game': ['Abertura dos Quatro Cavalos', 'a'],
  'three knights opening': ['Abertura dos Três Cavalos', 'a'],
  'queens pawn game': ['Abertura do Peão da Dama', 'a'],
  'queens pawn opening': ['Abertura do Peão da Dama', 'a'],
  'kings pawn game': ['Abertura do Peão do Rei', 'a'],
  'kings pawn opening': ['Abertura do Peão do Rei', 'a'],
  'center game': ['Abertura Central', 'a'],
  'queens gambit': ['Gambito da Dama', 'o'],
  'queens gambit declined': ['Gambito da Dama Recusado', 'o'],
  'queens gambit accepted': ['Gambito da Dama Aceito', 'o'],
  'kings gambit': ['Gambito do Rei', 'o'],
  'evans gambit': ['Gambito Evans', 'o'],
  'danish gambit': ['Gambito Dinamarquês', 'o'],
  'englund gambit': ['Gambito Englund', 'o'],
  'benko gambit': ['Gambito Benko', 'o'],
  'blackmar diemer gambit': ['Gambito Blackmar-Diemer', 'o'],
  'london system': ['Sistema Londres', 'o'],
  'colle system': ['Sistema Colle', 'o'],
  'trompowsky attack': ['Ataque Trompowsky', 'o'],
  'kings indian attack': ['Ataque Índio do Rei', 'o'],
  'nimzo larsen attack': ['Ataque Nimzowitsch-Larsen', 'o'],
  'nimzowitsch larsen attack': ['Ataque Nimzowitsch-Larsen', 'o'],
}

const normalize = (name: string) => name.toLowerCase().replace(/['’]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()

export function openingLabel(family: string): { name: string; article: Article | null } {
  const known = FAMILY_NAMES[normalize(family)]
  return known ? { name: known[0], article: known[1] } : { name: family, article: null }
}

const withArticle = (family: string) => {
  const { name, article } = openingLabel(family)
  return article ? `${article} ${name}` : name
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`
const games = (n: number) => `${n} ${n === 1 ? 'partida' : 'partidas'}`
// The platform was too slow and only part of the games arrived: say so, plainly, once.
export function partialSentence(diagnosis: Pick<OpeningDiagnosis, 'partial' | 'gamesAnalyzed' | 'platform'>): string | null {
  if (!diagnosis.partial) return null
  const these = diagnosis.gamesAnalyzed === 1 ? 'essa' : 'essas'
  return (
    `Lemos ${diagnosis.gamesAnalyzed} das suas últimas partidas: o ${PLATFORM_LABEL[diagnosis.platform]} estava lento. ` +
    `O diagnóstico usa ${these}.`
  )
}

export const colorLabel = (color: 'white' | 'black') => (color === 'white' ? 'de brancas' : 'de pretas')

export function scoreSentence(stat: OpeningStat): string {
  return (
    `Com ${withArticle(stat.family)} ${colorLabel(stat.color)}, você fez ${percent(stat.score)} dos pontos em ${games(stat.games)}. ` +
    `Pelo rating dos adversários, o esperado era ${percent(stat.expectedScore)}.`
  )
}

export function marginSentence(stat: OpeningStat): string {
  const margin = `margem de erro de ${Math.round(stat.marginOfError * 100)} pontos percentuais`
  if (stat.confidence === 'high') return `A diferença é grande demais para ser só azar (${margin}).`
  if (stat.confidence === 'moderate') return `É provável que não seja azar, mas a amostra ainda é pequena (${margin}).`
  return `A diferença cabe no acaso (${margin}).`
}

export function evaluationSentence(evaluation: { games: number; averageCp: number }): string {
  const intro = `Nas ${evaluation.games} partidas com análise da engine, você saiu do 10º lance com`
  const pawns = Math.abs(evaluation.averageCp) / 100
  if (pawns < 0.3) return `${intro} a posição equilibrada, em média.`
  const amount = pawns.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const unit = pawns >= 1.95 ? 'peões' : 'peão'
  return `${intro} cerca de ${amount} ${unit} ${evaluation.averageCp < 0 ? 'a menos' : 'a mais'}, em média.`
}

// "4...Cc6" for the move at `ply` (0 = White's first).
function numberedMove(ply: number, san: string): string {
  const number = Math.floor(ply / 2) + 1
  return `${number}${ply % 2 === 0 ? '.' : '...'}${sanToLanguage(san, 'pt')}`
}

export function numberedLine(moves: string[]): string {
  return moves
    .map((san, ply) => (ply % 2 === 0 ? `${Math.floor(ply / 2) + 1}.${sanToLanguage(san, 'pt')}` : sanToLanguage(san, 'pt')))
    .join(' ')
}

// The pieces of the deviation sentence, so the page can set the moves like a chess book.
export function deviationParts(deviation: CourseDeviation): { games: string; played: string; course: string } {
  const ply = deviation.line.length
  return {
    games: games(deviation.games),
    played: numberedMove(ply, deviation.played),
    course: deviation.courseMoves.map((san) => numberedMove(ply, san)).join(' ou '),
  }
}

export function deviationSentence(deviation: CourseDeviation): string {
  const parts = deviationParts(deviation)
  return `Em ${parts.games} você saiu da linha do curso em ${parts.played}; o curso joga ${parts.course}.`
}

export function fenAfterMoves(moves: string[]): string {
  const chess = new Chess()
  for (const san of moves) {
    try {
      chess.move(san)
    } catch {
      break
    }
  }
  return chess.fen()
}

export function courseHref(course: { slug: string; family: string | null }): string {
  return `/openings/${course.family ?? course.slug}`
}

type Param = string | string[] | undefined

const USERNAME = /^[A-Za-z0-9_-]{2,30}$/

export function parseDiagnosisParams(params: { plataforma?: Param; usuario?: Param }): { platform: GamePlatform; username: string } | null {
  const { plataforma, usuario } = params
  if (typeof plataforma !== 'string' || typeof usuario !== 'string') return null
  const username = usuario.trim()
  if (!(GAME_PLATFORMS as readonly string[]).includes(plataforma) || !USERNAME.test(username)) return null
  return { platform: plataforma as GamePlatform, username }
}
