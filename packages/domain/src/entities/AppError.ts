import { isLikelyBot } from '../metrics/ProductEvent'

// Something that broke for whoever was using the site, as the owner's list keeps it. What it says is
// about the code, never about the person: what was typed, addresses and tokens are taken out here,
// before anything is stored.

// Where it was caught: the API, the web server, the browser, or an action of the web server that
// already answered "try again" to the person.
export const ERROR_ORIGINS = ['api', 'web', 'browser', 'action'] as const
export type ErrorOrigin = (typeof ERROR_ORIGINS)[number]

export interface RawFailure {
  origin: ErrorOrigin
  // The route as the code writes it (/lessons/[lessonId]) or the name of the action, never an address.
  place: string
  kind: string
  message: string
  stack?: string | null
  // The commit running.
  version?: string | null
  userAgent?: string | null
}

export interface AppFailure {
  // The same for every time the same thing breaks.
  fingerprint: string
  origin: ErrorOrigin
  place: string
  kind: string
  message: string
  // The lines of the stack that are our code.
  trace: string | null
  version: string | null
}

const MAX_MESSAGE = 200
const MAX_PLACE = 120
const MAX_KIND = 60
const MAX_VERSION = 40
const MAX_FRAMES = 5
const MAX_FRAME = 200

const EXTENSION = /(chrome|moz|safari-web|safari|ms-browser)-extension:/i
const BROWSER_CODE = /\/(_next|stockfish|maia)\//

// Nobody's defect: the person left the page or lost the connection, a page of the previous deploy, a
// refusal the screen explains.
const GAVE_UP_KIND = /^(AbortError|ResponseAborted|NotAllowedError)$/
const GAVE_UP = /^(aborted|this operation was aborted|the (user|operation) (was )?aborted(?! due to timeout)|signal is aborted)/i
const OFFLINE = /^(failed to fetch|load failed|network ?error|the internet connection appears|the network connection was lost|cancelled|cancelado|annulé|abgebrochen)/i
const OLD_PAGE = /failed to find server action|server action .* was not found|older or newer deployment/i
const NEXT_SIGNAL = /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR)/
// 5xx: the API keeps its own, with the reason. The others are answers, not failures.
const TOLD_BY_THE_API = /^API error (401|403|409|429|5\d\d)\b/

export function isNoise({ origin, kind, message, stack, userAgent }: RawFailure): boolean {
  if (GAVE_UP_KIND.test(kind) || GAVE_UP.test(message) || OLD_PAGE.test(message) || NEXT_SIGNAL.test(message)) return true
  if (origin !== 'browser') return TOLD_BY_THE_API.test(message)
  if (isLikelyBot(userAgent) || OFFLINE.test(message)) return true
  if (/^script error\.?$/i.test(message) || message.includes('ResizeObserver loop')) return true
  // An extension, or a script an app's built-in browser adds to the page.
  return EXTENSION.test(`${message} ${stack ?? ''}`) || !BROWSER_CODE.test(stack ?? '')
}

// "API error 400: {body}" carries the whole answer: the status and the stable code say enough.
function apiAnswer(message: string): string | null {
  const status = /^API error (\d{3})\b/.exec(message)?.[1]
  if (!status) return null
  const code = /"code":"([A-Z_]{3,40})"/.exec(message)?.[1]
  return code ? `API error ${status} ${code}` : `API error ${status}`
}

// A quote may be of what the person typed. The names the language itself quotes stay.
const LANGUAGE_NAME = /\b(reading|setting|property) '[\w$]{1,40}'/g
const NAME_IN_BACKTICKS = /^[\w.$()[\]]{1,60}$/

function withoutQuotes(text: string): string {
  // In the marks, 0 stands for a quote taken out and the rest for the names that stay.
  const kept: string[] = ['"…"']
  return text
    .replace(LANGUAGE_NAME, (name) => `\u0000${kept.push(name) - 1}\u0000`)
    .replace(/"[^"]*"|“[^”]*”/g, '\u00000\u0000')
    // A quote cut in the middle.
    .replace(/["“].*$/, '\u00000\u0000')
    .replace(/(^|\W)'[^']*'(?!\w)/g, "$1'…'")
    .replace(/`([^`]*)`/g, (quote, inside: string) => (NAME_IN_BACKTICKS.test(inside) ? quote : '`…`'))
    .replace(/\u0000(\d+)\u0000/g, (_, index: string) => kept[Number(index)])
}

export function cleanErrorMessage(raw: string): string {
  const answer = apiAnswer(raw)
  if (answer) return answer
  // Prisma writes the query between its first line and the reason, with the values in it.
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean)
  const told = lines.length > 1 ? `${lines[0]} ${lines[lines.length - 1]}` : (lines[0] ?? '')

  return withoutQuotes(
    told
      .slice(0, 2_000)
      .replace(/=\([^)]*\)/g, '=(…)')
      .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, '[e-mail]')
      .replace(/\b[a-z][a-z+.-]*:\/\/\S+/gi, '[link]')
      .replace(/\b(bearer +|(?:token|secret|password|senha)\s*[=:]\s*)\S+/gi, '$1[…]'),
  )
    .replace(/\d{4}-\d\d-\d\d(T[\d:.]+Z?)?/g, '[n]')
    // Ids and tokens: long, with a digit somewhere.
    .replace(/[\w-]{16,}(\.[\w-]+)*/g, (word) => (/\d/.test(word) ? '[id]' : word))
    .replace(/\b[\w.-]+:\d{2,5}\b/g, '[host]')
    .replace(/\b[0-9a-f]{0,4}(:[0-9a-f]{0,4}){3,}/gi, '[ip]')
    // Phones, documents, addresses of the internet.
    .replace(/\d[\d.,:/()-]{4,}/g, '[n]')
    .replace(/\s+/g, ' ')
    .slice(0, MAX_MESSAGE)
}

const OTHERS_CODE = /node_modules|node:|\binternal\/|<anonymous>:|\[native code\]/

// The first lines of the stack that are our code, without the folders of the machine or the site.
export function ownFrames(stack: string | null | undefined): string | null {
  const frames = (stack ?? '')
    .split('\n')
    .map((line) => line.trim())
    // "at f (file:1:2)" in Chrome and Node, "f@file:1:2" in Firefox and Safari.
    .filter((line) => (/^at\s/.test(line) || /@\S*:\d+$/.test(line)) && /:\d+/.test(line) && !OTHERS_CODE.test(line) && !EXTENSION.test(line))
    .slice(0, MAX_FRAMES)
    .map((line) =>
      line
        .replace(/file:\/+/g, '/')
        .replace(/https?:\/\/[^/\s)]+/g, '')
        .replace(/\?[^:\s)]*/g, '')
        .replace(/(^|[\s(@])[^\s(@]*?[\\/](apps|packages)[\\/]/g, '$1$2/')
        .replace(/\\/g, '/')
        .slice(0, MAX_FRAME),
    )
  return frames.length > 0 ? frames.join('\n') : null
}

// The numbers of a message change from one time to the next, but these tell which error it is.
const sameWords = (message: string) => message.replace(/(#|API error )?\b\d+\b/g, (number, name?: string) => (name ? number : 'N'))

// The build renames the web's files at every deploy; the API's keep their names.
function whereInTheApi(trace: string | null): string {
  return trace?.split('\n')[0].replace(/:\d+/g, '') ?? ''
}

export function readFailure(raw: RawFailure): AppFailure {
  const place = raw.place.replace(/[^\w\-/[\]().: ]/g, '').slice(0, MAX_PLACE) || '?'
  const kind = raw.kind.replace(/[^\w.]/g, '').slice(0, MAX_KIND) || 'Error'
  const message = cleanErrorMessage(raw.message)
  const trace = ownFrames(raw.stack)
  const fingerprint = [raw.origin, place, kind, sameWords(message), ...(raw.origin === 'api' ? [whereInTheApi(trace)] : [])].join(' | ')
  return { fingerprint, origin: raw.origin, place, kind, message, trace, version: raw.version?.replace(/[^\w.-]/g, '').slice(0, MAX_VERSION) || null }
}

// The place of a failure of the database itself, which any page can meet.
export const DATABASE_PLACE = 'database'

// What the person was doing, in words that complete "quem estava ...". The first that matches.
const DOING: readonly [RegExp, string][] = [
  [/^database$/, 'usando o site, com o banco de dados sem responder'],
  [/sale-notices/, 'comprando um curso'],
  [/admin|ingestor/i, 'usando a administração do site'],
  [/previa|preview/i, 'abrindo a prévia de um curso'],
  [/register/i, 'criando a conta'],
  [/login/i, 'entrando na conta'],
  [/guest/i, 'entrando como visitante'],
  [/senha|password/i, 'trocando a senha'],
  [/resgatar|redeem|\/access\b/i, 'usando o código de um curso'],
  [/meus-dados|ajustes|account/i, 'mexendo nos dados da conta'],
  [/lembretes|reminder|unsubscribe/i, 'mudando o lembrete por e-mail'],
  [/course-request|requestCourse/i, 'pedindo um curso'],
  [/\/events\b|recordVisitor|recordLesson|recordSession/, 'abrindo uma página, na contagem de visitas'],
  [/diagnos/i, 'vendo o diagnóstico de aberturas'],
  [/quiz|archetype|auth\/profile/i, 'fazendo o quiz de estilo'],
  [/lessons\b|progress/i, 'estudando uma lição'],
  [/livro|openings/i, 'vendo os cursos'],
  [/treino|puzzles|mistakes|safety|coordinates/i, 'treinando'],
  [/\/play\b|sparring/i, 'jogando uma partida'],
  [/trilha|trail/i, 'seguindo a trilha'],
  [/painel/i, 'abrindo a página Hoje'],
  [/profile/i, 'vendo o perfil'],
  [/^(GET )?\/$/, 'abrindo a página inicial'],
]

export function whatWasGoingOn(place: string): string {
  return DOING.find(([pattern]) => pattern.test(place))?.[1] ?? 'usando o site'
}
