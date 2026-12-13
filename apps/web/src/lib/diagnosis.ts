import { Chess } from 'chess.js'
import {
  GAME_PLATFORMS,
  type CourseDeviation,
  type GamePlatform,
  type OpeningDiagnosis,
  type OpeningStat,
} from '@chess-openings/domain'
import { sanToLanguage } from './notation-words'
import { format, formatNumber, plural } from '@/i18n/format'
import { LOCALE_TAG, type Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export const PLATFORM_LABEL: Record<GamePlatform, string> = { lichess: 'Lichess', chesscom: 'Chess.com' }

export type DiagnosisSentences = Messages['diagnosis']['sentences']

// The article that goes before the name in a sentence ("com a Defesa Siciliana").
type Named = [name: string, article: string]

interface FamilyName {
  pt: Named
  en: Named
  es: Named
}

const pt = (name: string, article: 'a' | 'o'): Named => [name, article]
const es = (name: string, article: 'la' | 'el'): Named => [name, article]
const en = (name: string, article: 'the' | 'an' = 'the'): Named => [name, article]

// The families players meet most, in the names each language's books use. Keys are normalized
// (lowercase, no apostrophes or hyphens): Lichess writes "Queen's Gambit", Chess.com "Queens Gambit".
const FAMILY_NAMES: Record<string, FamilyName> = {
  'sicilian defense': { pt: pt('Defesa Siciliana', 'a'), en: en('Sicilian Defence'), es: es('Defensa Siciliana', 'la') },
  'french defense': { pt: pt('Defesa Francesa', 'a'), en: en('French Defence'), es: es('Defensa Francesa', 'la') },
  'caro kann defense': { pt: pt('Defesa Caro-Kann', 'a'), en: en('Caro-Kann Defence'), es: es('Defensa Caro-Kann', 'la') },
  'scandinavian defense': { pt: pt('Defesa Escandinava', 'a'), en: en('Scandinavian Defence'), es: es('Defensa Escandinava', 'la') },
  'pirc defense': { pt: pt('Defesa Pirc', 'a'), en: en('Pirc Defence'), es: es('Defensa Pirc', 'la') },
  'modern defense': { pt: pt('Defesa Moderna', 'a'), en: en('Modern Defence'), es: es('Defensa Moderna', 'la') },
  'alekhine defense': { pt: pt('Defesa Alekhine', 'a'), en: en("Alekhine's Defence"), es: es('Defensa Alekhine', 'la') },
  'alekhines defense': { pt: pt('Defesa Alekhine', 'a'), en: en("Alekhine's Defence"), es: es('Defensa Alekhine', 'la') },
  'owen defense': { pt: pt('Defesa Owen', 'a'), en: en("Owen's Defence"), es: es('Defensa Owen', 'la') },
  'owens defense': { pt: pt('Defesa Owen', 'a'), en: en("Owen's Defence"), es: es('Defensa Owen', 'la') },
  'petrovs defense': { pt: pt('Defesa Petrov', 'a'), en: en("Petrov's Defence"), es: es('Defensa Petrov', 'la') },
  'russian game': { pt: pt('Defesa Petrov', 'a'), en: en("Petrov's Defence"), es: es('Defensa Petrov', 'la') },
  'philidor defense': { pt: pt('Defesa Philidor', 'a'), en: en('Philidor Defence'), es: es('Defensa Philidor', 'la') },
  'dutch defense': { pt: pt('Defesa Holandesa', 'a'), en: en('Dutch Defence'), es: es('Defensa Holandesa', 'la') },
  'slav defense': { pt: pt('Defesa Eslava', 'a'), en: en('Slav Defence'), es: es('Defensa Eslava', 'la') },
  'semi slav defense': { pt: pt('Defesa Semi-Eslava', 'a'), en: en('Semi-Slav Defence'), es: es('Defensa Semieslava', 'la') },
  'kings indian defense': { pt: pt('Defesa Índia do Rei', 'a'), en: en("King's Indian Defence"), es: es('Defensa India de Rey', 'la') },
  'queens indian defense': { pt: pt('Defesa Índia da Dama', 'a'), en: en("Queen's Indian Defence"), es: es('Defensa India de Dama', 'la') },
  'queens indian accelerated': {
    pt: pt('Defesa Índia da Dama Acelerada', 'a'),
    en: en("Accelerated Queen's Indian"),
    es: es('Defensa India de Dama Acelerada', 'la'),
  },
  'nimzo indian defense': { pt: pt('Defesa Nimzo-Índia', 'a'), en: en('Nimzo-Indian Defence'), es: es('Defensa Nimzoindia', 'la') },
  'indian defense': { pt: pt('Defesa Índia', 'a'), en: en('Indian Defence'), es: es('Defensa India', 'la') },
  'indian game': { pt: pt('Defesa Índia', 'a'), en: en('Indian Defence'), es: es('Defensa India', 'la') },
  // The platforms' name for a game they could not classify.
  unknown: { pt: pt('Abertura sem classificação', 'a'), en: en('Unclassified opening', 'an'), es: es('Apertura sin clasificar', 'la') },
  'old indian defense': { pt: pt('Defesa Índia Antiga', 'a'), en: en('Old Indian Defence'), es: es('Defensa India Antigua', 'la') },
  'grunfeld defense': { pt: pt('Defesa Grünfeld', 'a'), en: en('Grünfeld Defence'), es: es('Defensa Grünfeld', 'la') },
  'benoni defense': { pt: pt('Defesa Benoni', 'a'), en: en('Benoni Defence'), es: es('Defensa Benoni', 'la') },
  'budapest defense': { pt: pt('Defesa Budapeste', 'a'), en: en('Budapest Defence'), es: es('Defensa Budapest', 'la') },
  'italian game': { pt: pt('Abertura Italiana', 'a'), en: en('Italian Game'), es: es('Apertura Italiana', 'la') },
  'ruy lopez': { pt: pt('Abertura Espanhola', 'a'), en: en('Ruy Lopez'), es: es('Apertura Española', 'la') },
  'ruy lopez opening': { pt: pt('Abertura Espanhola', 'a'), en: en('Ruy Lopez'), es: es('Apertura Española', 'la') },
  'scotch game': { pt: pt('Abertura Escocesa', 'a'), en: en('Scotch Game'), es: es('Apertura Escocesa', 'la') },
  'vienna game': { pt: pt('Abertura Vienense', 'a'), en: en('Vienna Game'), es: es('Apertura Vienesa', 'la') },
  'bishops opening': { pt: pt('Abertura do Bispo', 'a'), en: en("Bishop's Opening"), es: es('Apertura de Alfil', 'la') },
  'english opening': { pt: pt('Abertura Inglesa', 'a'), en: en('English Opening'), es: es('Apertura Inglesa', 'la') },
  'reti opening': { pt: pt('Abertura Réti', 'a'), en: en('Réti Opening'), es: es('Apertura Réti', 'la') },
  'zukertort opening': { pt: pt('Abertura Zukertort', 'a'), en: en('Zukertort Opening'), es: es('Apertura Zukertort', 'la') },
  'catalan opening': { pt: pt('Abertura Catalã', 'a'), en: en('Catalan Opening'), es: es('Apertura Catalana', 'la') },
  'polish opening': { pt: pt('Abertura Polonesa', 'a'), en: en('Polish Opening'), es: es('Apertura Polaca', 'la') },
  'bird opening': { pt: pt('Abertura Bird', 'a'), en: en("Bird's Opening"), es: es('Apertura Bird', 'la') },
  'hungarian opening': { pt: pt('Abertura Húngara', 'a'), en: en('Hungarian Opening'), es: es('Apertura Húngara', 'la') },
  'ponziani opening': { pt: pt('Abertura Ponziani', 'a'), en: en('Ponziani Opening'), es: es('Apertura Ponziani', 'la') },
  'four knights game': { pt: pt('Abertura dos Quatro Cavalos', 'a'), en: en('Four Knights Game'), es: es('Apertura de los Cuatro Caballos', 'la') },
  'three knights opening': { pt: pt('Abertura dos Três Cavalos', 'a'), en: en('Three Knights Opening'), es: es('Apertura de los Tres Caballos', 'la') },
  'queens pawn game': { pt: pt('Abertura do Peão da Dama', 'a'), en: en("Queen's Pawn Game"), es: es('Apertura de Peón de Dama', 'la') },
  'queens pawn opening': { pt: pt('Abertura do Peão da Dama', 'a'), en: en("Queen's Pawn Game"), es: es('Apertura de Peón de Dama', 'la') },
  'kings pawn game': { pt: pt('Abertura do Peão do Rei', 'a'), en: en("King's Pawn Game"), es: es('Apertura de Peón de Rey', 'la') },
  'kings pawn opening': { pt: pt('Abertura do Peão do Rei', 'a'), en: en("King's Pawn Game"), es: es('Apertura de Peón de Rey', 'la') },
  'center game': { pt: pt('Abertura Central', 'a'), en: en('Centre Game'), es: es('Apertura del Centro', 'la') },
  'queens gambit': { pt: pt('Gambito da Dama', 'o'), en: en("Queen's Gambit"), es: es('Gambito de Dama', 'el') },
  'queens gambit declined': { pt: pt('Gambito da Dama Recusado', 'o'), en: en("Queen's Gambit Declined"), es: es('Gambito de Dama Rehusado', 'el') },
  'queens gambit accepted': { pt: pt('Gambito da Dama Aceito', 'o'), en: en("Queen's Gambit Accepted"), es: es('Gambito de Dama Aceptado', 'el') },
  'kings gambit': { pt: pt('Gambito do Rei', 'o'), en: en("King's Gambit"), es: es('Gambito de Rey', 'el') },
  'evans gambit': { pt: pt('Gambito Evans', 'o'), en: en('Evans Gambit'), es: es('Gambito Evans', 'el') },
  'danish gambit': { pt: pt('Gambito Dinamarquês', 'o'), en: en('Danish Gambit'), es: es('Gambito Danés', 'el') },
  'englund gambit': { pt: pt('Gambito Englund', 'o'), en: en('Englund Gambit'), es: es('Gambito Englund', 'el') },
  'benko gambit': { pt: pt('Gambito Benko', 'o'), en: en('Benko Gambit'), es: es('Gambito Benko', 'el') },
  'blackmar diemer gambit': { pt: pt('Gambito Blackmar-Diemer', 'o'), en: en('Blackmar-Diemer Gambit'), es: es('Gambito Blackmar-Diemer', 'el') },
  'london system': { pt: pt('Sistema Londres', 'o'), en: en('London System'), es: es('Sistema Londres', 'el') },
  'colle system': { pt: pt('Sistema Colle', 'o'), en: en('Colle System'), es: es('Sistema Colle', 'el') },
  'trompowsky attack': { pt: pt('Ataque Trompowsky', 'o'), en: en('Trompowsky Attack'), es: es('Ataque Trompowsky', 'el') },
  'kings indian attack': { pt: pt('Ataque Índio do Rei', 'o'), en: en("King's Indian Attack"), es: es('Ataque Indio de Rey', 'el') },
  'nimzo larsen attack': { pt: pt('Ataque Nimzowitsch-Larsen', 'o'), en: en('Nimzo-Larsen Attack'), es: es('Ataque Nimzowitsch-Larsen', 'el') },
  'nimzowitsch larsen attack': {
    pt: pt('Ataque Nimzowitsch-Larsen', 'o'),
    en: en('Nimzo-Larsen Attack'),
    es: es('Ataque Nimzowitsch-Larsen', 'el'),
  },
}

const normalize = (name: string) => name.toLowerCase().replace(/['’]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()

export function openingLabel(family: string, locale: Locale): { name: string; article: string | null } {
  const known = FAMILY_NAMES[normalize(family)]
  if (!known) return { name: family, article: null }
  const [name, article] = known[locale]
  return { name, article }
}

const withArticle = (family: string, locale: Locale) => {
  const { name, article } = openingLabel(family, locale)
  return article ? `${article} ${name}` : name
}

export const percent = (locale: Locale, fraction: number) => formatNumber(locale, fraction, { style: 'percent', maximumFractionDigits: 0 })
const games = (n: number, t: DiagnosisSentences, locale: Locale) => plural(locale, n, t.games)
export const colorLabel = (color: 'white' | 'black', t: DiagnosisSentences) => t[color]
// The platform was too slow and only part of the games arrived: say so, plainly, once.
export function partialSentence(
  diagnosis: Pick<OpeningDiagnosis, 'partial' | 'gamesAnalyzed' | 'platform'>,
  t: DiagnosisSentences,
  locale: Locale,
): string | null {
  if (!diagnosis.partial) return null
  return plural(locale, diagnosis.gamesAnalyzed, t.partial, { platform: PLATFORM_LABEL[diagnosis.platform] })
}

export function scoreSentence(stat: OpeningStat, t: DiagnosisSentences, locale: Locale): string {
  return format(t.score, {
    opening: withArticle(stat.family, locale),
    color: colorLabel(stat.color, t),
    score: percent(locale, stat.score),
    games: games(stat.games, t, locale),
    expected: percent(locale, stat.expectedScore),
  })
}

export function marginSentence(stat: OpeningStat, t: DiagnosisSentences, locale: Locale): string {
  const margin = format(t.margin, { points: formatNumber(locale, Math.round(stat.marginOfError * 100)) })
  return format(t[stat.confidence], { margin })
}

export function evaluationSentence(evaluation: { games: number; averageCp: number }, t: DiagnosisSentences, locale: Locale): string {
  const intro = plural(locale, evaluation.games, t.evaluationIntro)
  const exact = Math.abs(evaluation.averageCp) / 100
  if (exact < 0.3) return format(t.evaluationEven, { intro })
  const pawns = Math.round(exact * 10) / 10
  // "0,9 peão" but "0.9 pawns": the plural follows the number as written, decimal included.
  const digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 }
  const form = new Intl.PluralRules(LOCALE_TAG[locale], digits).select(pawns) === 'one' ? t.pawns.one : t.pawns.other
  const amount = format(form, { amount: formatNumber(locale, pawns, digits) })
  return format(evaluation.averageCp < 0 ? t.evaluationBehind : t.evaluationAhead, { intro, pawns: amount })
}

// "4...Cc6" for the move at `ply` (0 = White's first). Outside a course, so the letters are the
// ones of the interface language.
function numberedMove(ply: number, san: string, locale: Locale): string {
  const number = Math.floor(ply / 2) + 1
  return `${number}${ply % 2 === 0 ? '.' : '...'}${sanToLanguage(san, locale)}`
}

export function numberedLine(moves: string[], locale: Locale): string {
  return moves
    .map((san, ply) => (ply % 2 === 0 ? `${Math.floor(ply / 2) + 1}.${sanToLanguage(san, locale)}` : sanToLanguage(san, locale)))
    .join(' ')
}

// The pieces of the deviation sentence, so the page can set the moves like a chess book.
export function deviationParts(
  deviation: CourseDeviation,
  t: DiagnosisSentences,
  locale: Locale,
): { games: string; played: string; course: string } {
  const ply = deviation.line.length
  return {
    games: games(deviation.games, t, locale),
    played: numberedMove(ply, deviation.played, locale),
    course: deviation.courseMoves.map((san) => numberedMove(ply, san, locale)).join(` ${t.or} `),
  }
}

export function deviationSentence(deviation: CourseDeviation, t: DiagnosisSentences, locale: Locale): string {
  return format(t.deviation, deviationParts(deviation, t, locale))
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
