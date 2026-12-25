import type {
  AccessCodeStatus,
  AppErrorList,
  KnowsMoves,
  TrailProgress,
  CoordinateOverview,
  CoordinateRoundInput,
  CoordinateRoundOutcome,
  FoundGameMistake,
  GameMistakeAttemptOutcome,
  GameMistakeNext,
  GameMistakeOverview,
  SafetyAttemptOutcome,
  SafetyNext,
  SafetyOverview,
  MistakeGames,
  SavedGameMistakes,
  PuzzleAttemptOutcome,
  PuzzleDaily,
  PuzzleNext,
  PuzzleOverview,
  PuzzleRun,
  PuzzleRushOutcome,
  PuzzleRushStart,
  PuzzleSource,
  AccessMode,
  CourseRequestRanking,
  VisitorEventType,
  BuyPlace,
  VisitSource,
  CourseLadder,
  CourseMonth,
  CourseOffer,
  CoursePriceInput,
  PresaleTally,
  CourseOfferInput, CoursePreview,
  CourseStatus,
  SaleKey,
  ExerciseCompletion,
  GamePlatform,
  Language,
  LessonDetail,
  OpeningDiagnosis,
  OpeningChoice,
  OpeningDetail,
  OpeningStart,
  OpeningStyle,
  OpeningCover,
  OpeningSummary,
  PieceColor,
  KeptMove,
  RatingBand,
  RatingBandSource,
  RepertoireMoveSource,
  RepertoireAttemptOutcome,
  RepertoireNext,
  RepertoireClimb,
  RepertoireGames,
  RepertoirePage,
  PracticeAttempt,
  PracticeDetail,
  ProductMetrics,
  MetricsPeriod,
  UserProfile,
  ShellSummary,
  Notebook,
  StudentRecord,
  StudyDayReport,
  PomodoroOutcome,
  SparringCourse,
  NextOpponent,
  SparringReward,
} from '@chess-openings/domain'
import { headers as requestHeaders } from 'next/headers'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { apiBase } from './api-base'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER, clientIpFrom, clientIpSecret } from './client-ip'
import { lockedCourseFrom, redeemErrorCode, type LockedCourse, type RedeemErrorCode } from './course-access'
import { reportError } from './report-error'
import type { AdminCheckout, AdminPrice } from './money-back'
import type { PurchaseOutcome } from './purchase'
import type { SalesPage } from './sale-state'
import type { SparringReport } from './sparring'

export interface ApiUser {
  id: string
  email: string
  name: string | null
  role: string
  styleArchetype: string | null
  xp: number
  streak: number
}

export interface AuthResponse {
  token: string
  user: ApiUser
}

// A course in the admin's list, drafts included.
export interface AdminCourse {
  course: string
  name: string
  language: Language
  isTutorial: boolean
  status: CourseStatus
  previewKey: string | null
  lessonCount: number
  mode: AccessMode
  freeLessonCount: number
  holders: number
}

// What the students asked the assistant of a course in a month, and its switch.
export interface CourseQuestions {
  enabled: boolean
  ceilingCents: number
  hasKey: boolean
  spentCents: number
  asked: number
  side: PieceColor
  positions: { fen: string; count: number; questions: string[] }[]
  withoutLecture: string[]
}

export interface DueReview {
  nextReview: string
  // SM-2 easiness: drops below the initial 2.5 once an answer was imperfect.
  easinessFactor: number
  // Days the line was away (see daysAway in the domain): the same number the end of the lesson tells.
  daysAway: number
  // The student left this line in a game, and it came back for that. Absent in an older API.
  leftBook?: boolean
  exercise: {
    id: string
    title: string
    cardKind: 'CRITICAL' | 'TRAP' | null
    // Moves the student plays from memory.
    studentMoves: number
    lesson: {
      id: string
      title: string
      order: number
      opening: { name: string; slug: string; language: Language }
    }
  }
}

// Tells the API who the visitor is, for its per-visitor rate limits. Outside a request (there
// is none at build time) there is no visitor to name.
async function visitorHeaders(): Promise<Record<string, string>> {
  let ip: string | null = null
  try {
    ip = clientIpFrom(await requestHeaders())
  } catch {
    return {}
  }
  return ip ? { [CLIENT_IP_HEADER]: ip, [CLIENT_IP_SECRET_HEADER]: clientIpSecret() } : {}
}

type FetchOptions = Omit<RequestInit, 'body' | 'signal'> & { token?: string; body?: string; timeoutMs?: number }

export const EXPIRED_SESSION_PATH = '/sessao-expirada'

// The owner's numbers are not worth a wait: an event that takes longer is dropped.
const EVENT_TIMEOUT_MS = 2_000

// The guest session that sends a sign-up or login. Not `token`: a wrong password there is a 401
// about the credentials, not about the session.
const asGuest = (guestToken?: string): HeadersInit => (guestToken ? { Authorization: `Bearer ${guestToken}` } : {})

// A page waits this long for the API and then shows its error screen, instead of hanging with it.
const READ_TIMEOUT_MS = 10_000
// And a button this long: past it the answer is "no answer", and the student may try again. The API
// may still record what it was sent, so whatever pays carries an id that makes a resend safe.
const WRITE_TIMEOUT_MS = 15_000
// The end of a lesson has its own shorter wait on the screen (COMPLETION_TIMEOUT_MS), and an answer
// that arrives after it still counts; a deleted account cannot be asked twice. Both get the time of
// the API's own transactions, which stop at 15 s.
const LONG_WRITE_TIMEOUT_MS = 35_000
// The API itself waits for somebody else: Lichess or Chess.com, behind others in line, or the
// e-mail server.
const OUTSIDE_TIMEOUT_MS = 120_000
// A whole study: the download and a transaction of up to 120 s.
const IMPORT_TIMEOUT_MS = 180_000

interface ApiAnswer {
  ok: boolean
  status: number
  text: string
}

// Every read goes through here. A fetch with a signal is one Next no longer merges with its equals
// (the layout, the page and its metadata ask for the same things), so cache() merges them, within
// one render. The text is what is shared: each caller parses an object of its own.
const read = cache(async (path: string, token: string | undefined, timeoutMs: number): Promise<ApiAnswer> => {
  const headers = new Headers(await visitorHeaders())
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch(`${apiBase()}${path}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
  return { ok: res.ok, status: res.status, text: await res.text() }
})

async function write(path: string, { token, timeoutMs = WRITE_TIMEOUT_MS, ...init }: FetchOptions): Promise<ApiAnswer> {
  const headers = new Headers(init.headers)
  for (const [name, value] of Object.entries(await visitorHeaders())) headers.set(name, value)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`${apiBase()}${path}`, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
  return { ok: res.ok, status: res.status, text: await res.text() }
}

async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { token } = options
  const { ok, status, text } = await (options.method ? write(path, options) : read(path, token, options.timeoutMs ?? READ_TIMEOUT_MS))
  // The API refuses a session token issued before the password was reset (or of an account
  // that no longer exists): the cookie is dead, so it is cleared and the student signs in again.
  if (status === 401 && token) redirect(EXPIRED_SESSION_PATH)
  if (!ok) throw new Error(`API error ${status}: ${text}`)

  return (text ? JSON.parse(text) : undefined) as T
}

async function apiFetchNullable<T>(path: string, options: FetchOptions = {}): Promise<T | null> {
  try {
    return await apiFetch<T>(path, options)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 404')) return null
    throw error
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// A paid lesson past the free sample comes back as a 403 naming the course, so the page can
// offer to unlock it instead of showing an error.
export type LessonOutcome = { status: 'ok'; lesson: LessonDetail } | { status: 'locked'; course: LockedCourse }

async function openLesson(id: string, token: string): Promise<LessonOutcome | null> {
  const { ok, status, text } = await read(`/lessons/${encodeURIComponent(id)}`, token, READ_TIMEOUT_MS)
  if (status === 401) redirect(EXPIRED_SESSION_PATH)
  if (ok) return { status: 'ok', lesson: JSON.parse(text) as LessonDetail }
  if (status === 404) return null
  const course = status === 403 ? lockedCourseFrom(parseJson(text)) : null
  if (course) return { status: 'locked', course }
  throw new Error(`API error ${status}: ${text}`)
}

export type RedeemResult = { ok: true; course: string; already: boolean } | { ok: false; code: RedeemErrorCode }

async function redeemCode(code: string, token: string): Promise<RedeemResult> {
  const res = await write('/access/redeem', { method: 'POST', body: JSON.stringify({ code }), token })
  const body = parseJson(res.text) as { course?: string; alreadyHadAccess?: boolean } | null
  if (res.ok && body?.course) return { ok: true, course: body.course, already: body.alreadyHadAccess ?? false }
  if (res.status >= 500) throw new Error(`API error ${res.status}`)
  return { ok: false, code: redeemErrorCode(res.status, body) }
}

// The API gives up writing at 25 s.
const ASSISTANT_TIMEOUT_MS = 35_000

// Handed over as it arrives: the first line comes seconds before the last one.
async function askAssistant(body: string, token: string, signal: AbortSignal): Promise<Response> {
  const headers = new Headers(await visitorHeaders())
  headers.set('Authorization', `Bearer ${token}`)
  headers.set('Content-Type', 'application/json')
  try {
    const res = await fetch(`${apiBase()}/assistant/ask`, { method: 'POST', cache: 'no-store', headers, body, signal: AbortSignal.any([signal, AbortSignal.timeout(ASSISTANT_TIMEOUT_MS)]) })
    // The reason of a refusal is for the logs of the API, not for the page.
    return res.ok ? new Response(res.body, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } }) : new Response(null, { status: res.status })
  } catch (error) {
    if (!signal.aborted) reportError('assistant: ask', error)
    return new Response(null, { status: 504 })
  }
}

export interface AccessCodeRow {
  code: string
  course: string
  maxUses: number
  usedCount: number
  expiresAt: string | null
  note: string | null
  createdAt: string
  redeemedBy: string[]
}

// A diagnosis can fail for reasons the visitor should read (no such player, the platform is
// throttling, too many diagnoses), so those come back as a failure the page explains. The API
// sends a stable code, not a sentence: the page writes it in the visitor's language.
export type DiagnosisOutcome =
  | { ok: true; diagnosis: OpeningDiagnosis }
  | { ok: false; status: number; code: string | null; retryAfterSeconds: number | null }

async function runDiagnosis(platform: GamePlatform, username: string, language: Language): Promise<DiagnosisOutcome> {
  const params = new URLSearchParams({ platform, username, language })
  const res = await fetch(`${apiBase()}/diagnosis?${params.toString()}`, {
    cache: 'no-store',
    headers: await visitorHeaders(),
    signal: AbortSignal.timeout(OUTSIDE_TIMEOUT_MS),
  })
  if (res.ok) return { ok: true, diagnosis: (await res.json()) as OpeningDiagnosis }
  if (res.status >= 500 && res.status !== 503) throw new Error(`API error ${res.status}: ${await res.text()}`)

  const body = (await res.json().catch(() => null)) as { code?: unknown; retryAfterSeconds?: unknown } | null
  return {
    ok: false,
    status: res.status,
    code: typeof body?.code === 'string' ? body.code : null,
    retryAfterSeconds: typeof body?.retryAfterSeconds === 'number' ? body.retryAfterSeconds : null,
  }
}

// The diagnosis the visitor already ran, from the API's memory: the share card and the link
// preview use it without spending the visitor's limit. null when there is none (or it failed).
async function cachedDiagnosis(platform: GamePlatform, username: string, language: Language): Promise<OpeningDiagnosis | null> {
  const params = new URLSearchParams({ platform, username, language })
  try {
    const res = await fetch(`${apiBase()}/diagnosis/cached?${params.toString()}`, {
      cache: 'no-store',
      headers: { [CLIENT_IP_SECRET_HEADER]: clientIpSecret() },
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    })
    return res.ok ? ((await res.json()) as OpeningDiagnosis) : null
  } catch {
    return null
  }
}

// For the share card when nothing is in memory: the API computes the diagnosis on a path of its
// own (outside the visitors' limit, under a budget for all cards). The platform read stops at
// 25 s with what arrived, so 30 s here is enough. null on any failure: the card goes generic.
async function diagnosisForCard(platform: GamePlatform, username: string, language: Language): Promise<OpeningDiagnosis | null> {
  const params = new URLSearchParams({ platform, username, language })
  try {
    const res = await fetch(`${apiBase()}/diagnosis/for-card?${params.toString()}`, {
      cache: 'no-store',
      headers: { [CLIENT_IP_SECRET_HEADER]: clientIpSecret() },
      signal: AbortSignal.timeout(30_000),
    })
    return res.ok ? ((await res.json()) as OpeningDiagnosis) : null
  } catch {
    return null
  }
}

export const apiClient = {
  openings: {
    // The token is optional: with it, each family comes with the path the student chose.
    findAll: (token?: string) => apiFetch<OpeningSummary[]>('/openings', { token }),
    // Public: the main line of each course's first lesson, for the landing page's covers.
    covers: () => apiFetch<OpeningCover[]>('/openings/covers'),
    findBySlug: (slug: string, token?: string) =>
      // With a token, the trail carries the student's progress and the chosen path.
      apiFetchNullable<OpeningDetail>(`/openings/${encodeURIComponent(slug)}`, { token }),
    // Where a game of the course begins; null for one that has nowhere (an endgame book).
    gameStart: (slug: string, lessonId: string | undefined, token?: string) =>
      apiFetchNullable<OpeningStart>(`/openings/${encodeURIComponent(slug)}/game-start${lessonId ? `?lesson=${encodeURIComponent(lessonId)}` : ''}`, { token }),
    choosePath: (family: string, style: OpeningStyle, token: string) =>
      apiFetch<OpeningChoice>(`/openings/${encodeURIComponent(family)}/choice`, {
        method: 'PUT',
        body: JSON.stringify({ style }),
        token,
      }),
    remove: (id: string, token: string) =>
      apiFetch<void>(`/openings/${id}`, { method: 'DELETE', token }),
  },
  diagnosis: {
    run: runDiagnosis,
    cached: cachedDiagnosis,
    forCard: diagnosisForCard,
  },
  puzzles: {
    overview: (token: string) => apiFetch<PuzzleOverview>('/puzzles/overview', { token }),
    next: (source: PuzzleSource, theme: string | undefined, token: string, after?: string) => {
      const params = new URLSearchParams({ source })
      if (theme) params.set('theme', theme)
      if (after) params.set('after', after)
      return apiFetch<PuzzleNext>(`/puzzles/next?${params.toString()}`, { token })
    },
    daily: (token: string) => apiFetch<PuzzleDaily | null>('/puzzles/daily', { token }),
    // Opens a run on the API (start time and puzzles served), checked again at the finish.
    startRush: (token: string) => apiFetch<PuzzleRushStart>('/puzzles/rush', { method: 'POST', token }),
    attempt: (puzzleId: string, run: PuzzleRun, attemptId: string, source: PuzzleSource, token: string) =>
      apiFetch<PuzzleAttemptOutcome>(`/puzzles/${encodeURIComponent(puzzleId)}/attempts`, {
        method: 'POST',
        body: JSON.stringify({ ...run, attemptId, source }),
        token,
      }),
    finishRush: (runId: string, score: number, token: string) =>
      apiFetch<PuzzleRushOutcome>(`/puzzles/rush/${encodeURIComponent(runId)}/finish`, { method: 'POST', body: JSON.stringify({ score }), token }),
  },
  mistakes: {
    games: (platform: GamePlatform, username: string, token: string) =>
      // Reads the platform while the student watches a progress screen, maybe behind others in line.
      apiFetch<MistakeGames>(`/mistakes/games?${new URLSearchParams({ platform, username }).toString()}`, { token, timeoutMs: OUTSIDE_TIMEOUT_MS }),
    save: (platform: GamePlatform, username: string, found: FoundGameMistake[], token: string) =>
      apiFetch<SavedGameMistakes>('/mistakes', { method: 'POST', body: JSON.stringify({ platform, username, found }), token, timeoutMs: OUTSIDE_TIMEOUT_MS }),
    overview: (token: string) => apiFetch<GameMistakeOverview>('/mistakes/overview', { token }),
    next: (token: string) => apiFetch<GameMistakeNext>('/mistakes/next', { token }),
    attempt: (mistakeId: string, run: PuzzleRun, attemptId: string, token: string) =>
      apiFetch<GameMistakeAttemptOutcome>(`/mistakes/${encodeURIComponent(mistakeId)}/attempts`, {
        method: 'POST',
        body: JSON.stringify({ ...run, attemptId }),
        token,
      }),
  },
  repertoire: {
    // Without a token, the repertoire of who has nothing yet.
    page: ({ band, language, at }: { band?: RatingBand; language: Language; at?: readonly string[] }, token?: string) =>
      apiFetch<RepertoirePage>(`/repertoire?${new URLSearchParams({ language, ...(band && { band }), ...(at && { at: at.join(' ') }) }).toString()}`, { token }),
    chooseBand: (band: RatingBand, token: string, source: RatingBandSource = 'CHOSEN') =>
      apiFetch<{ band: RatingBand }>('/repertoire/band', { method: 'PATCH', body: JSON.stringify({ band, source }), token }),
    // Without a token, the moves of somebody who has no answer yet.
    games: (platform: GamePlatform, username: string, token?: string) =>
      apiFetch<RepertoireGames>(`/repertoire/games?${new URLSearchParams({ platform, username }).toString()}`, { token, timeoutMs: OUTSIDE_TIMEOUT_MS }),
    climb: (from: RatingBand, token: string) => apiFetch<RepertoireClimb>(`/repertoire/climb?from=${from}`, { token }),
    keep: (choice: { color: PieceColor; line: string[]; move: string; source: RepertoireMoveSource }, token: string) =>
      apiFetch<KeptMove>('/repertoire/moves', { method: 'POST', body: JSON.stringify(choice), token }),
    next: (token: string) => apiFetch<RepertoireNext>('/repertoire/next', { token }),
    attempt: (moveId: string, run: PuzzleRun, attemptId: string, token: string) =>
      apiFetch<RepertoireAttemptOutcome>(`/repertoire/moves/${encodeURIComponent(moveId)}/attempts`, {
        method: 'POST',
        body: JSON.stringify({ ...run, attemptId }),
        token,
      }),
  },
  safety: {
    overview: (token: string) => apiFetch<SafetyOverview>('/safety/overview', { token }),
    next: (token: string) => apiFetch<SafetyNext>('/safety/next', { token }),
    // The squares tapped; the API computes the answer again and grades them.
    attempt: (cardId: string, squares: string[], attemptId: string, token: string) =>
      apiFetch<SafetyAttemptOutcome>(`/safety/${encodeURIComponent(cardId)}/attempts`, {
        method: 'POST',
        body: JSON.stringify({ squares, attemptId }),
        token,
      }),
  },
  coordinates: {
    overview: (token: string) => apiFetch<CoordinateOverview>('/coordinates/overview', { token }),
    // The answers of a finished round; the API grades them again. roundId makes a resend safe.
    finish: (roundId: string, round: CoordinateRoundInput, token: string) =>
      apiFetch<CoordinateRoundOutcome>('/coordinates/rounds', { method: 'POST', body: JSON.stringify({ roundId, ...round }), token }),
  },
  trail: {
    progress: (token: string, options: { skipRules?: boolean } = {}) =>
      apiFetch<TrailProgress>(options.skipRules ? '/trail?skip=rules' : '/trail', { token }),
    // "I already know how the pieces move", kept in the account.
    knowsMoves: (from: KnowsMoves, token: string) =>
      apiFetch<void>('/trail/knows-moves', { method: 'PUT', body: JSON.stringify({ from }), token }),
  },
  lessons: {
    open: openLesson,
  },
  access: {
    redeem: redeemCode,
    // Which course a code opens, before there is an account; null for a code that does not exist.
    preview: (code: string) =>
      apiFetchNullable<{ course: string; status: AccessCodeStatus }>('/access/preview', { method: 'POST', body: JSON.stringify({ code }) }),
  },
  checkout: {
    // The address of the page to pay on. The API sets the price and says who it does not sell to.
    open: (input: { course: string; country: string; language: Language }, token?: string) =>
      apiFetch<{ url: string }>('/checkout', { method: 'POST', body: JSON.stringify(input), token, timeoutMs: OUTSIDE_TIMEOUT_MS }),
    comeBack: (checkoutId: string) =>
      apiFetch<PurchaseOutcome>('/checkout/return', { method: 'POST', body: JSON.stringify({ checkoutId }), timeoutMs: OUTSIDE_TIMEOUT_MS }),
  },
  courseRequests: {
    // A signed-in player's token keeps their account on the request, to tell them when it is out.
    create: (input: { family: string; color: PieceColor; platform: GamePlatform; language: Language }, token?: string) =>
      apiFetch<{ created: boolean }>('/course-requests', { method: 'POST', body: JSON.stringify(input), token }),
  },
  events: {
    // For the owner's numbers. The visitor's IP goes in the visitor headers, like every call.
    record: (input: { type: VisitorEventType | 'lesson_start' | 'session_done'; lessonId?: string; userAgent?: string; source?: VisitSource; course?: string; place?: BuyPlace }, token?: string) =>
      // Server actions of one page run one after another: a slow API must not hold the rest.
      apiFetch<void>('/events', { method: 'POST', body: JSON.stringify(input), token, timeoutMs: EVENT_TIMEOUT_MS }),
  },
  previews: {
    // The book a secret link opens; null for a link that no longer works.
    look: (key: string) => apiFetchNullable<CoursePreview>('/course-previews/look', { method: 'POST', body: JSON.stringify({ key }) }),
    open: (key: string, token: string) =>
      apiFetch<{ course: string }>('/course-previews/open', { method: 'POST', body: JSON.stringify({ key }), token }),
    note: (note: { lessonId: string; move?: string; fen?: string; text: string }, token: string) =>
      apiFetch<void>('/course-previews/note', { method: 'POST', body: JSON.stringify(note), token, timeoutMs: OUTSIDE_TIMEOUT_MS }),
  },
  admin: {
    courses: (token: string) => apiFetch<AdminCourse[]>('/admin/courses', { token }),
    setCourseStatus: (course: string, status: CourseStatus, token: string) =>
      apiFetch<unknown>(`/admin/courses/${encodeURIComponent(course)}/status`, { method: 'PATCH', body: JSON.stringify({ status }), token }),
    courseContent: (course: string, token: string) =>
      apiFetch<{ offer: CourseOffer | null; lessons: { id: string; title: string; videoUrl: string | null }[] }>(
        `/admin/courses/${encodeURIComponent(course)}/offer`,
        { token },
      ),
    saveOffer: (course: string, offer: CourseOfferInput, token: string) =>
      apiFetch<CourseOffer>(`/admin/courses/${encodeURIComponent(course)}/offer`, { method: 'PUT', body: JSON.stringify(offer), token }),
    setLessonVideo: (lessonId: string, videoUrl: string, token: string) =>
      apiFetch<void>(`/admin/courses/lessons/${encodeURIComponent(lessonId)}/video`, { method: 'PUT', body: JSON.stringify({ videoUrl }), token }),
    courseMonth: (course: string, month: string, token: string) =>
      apiFetch<CourseMonth & { name: string; files: { slug: string; name: string }[] }>(
        `/admin/courses/${encodeURIComponent(course)}/report?${new URLSearchParams({ month }).toString()}`,
        { token },
      ),
    courseQuestions: (course: string, month: string, token: string) =>
      apiFetch<CourseQuestions>(`/admin/courses/${encodeURIComponent(course)}/assistant?${new URLSearchParams({ month }).toString()}`, { token }),
    saveAssistant: (course: string, settings: Pick<CourseQuestions, 'enabled' | 'ceilingCents'>, token: string) =>
      apiFetch<CourseQuestions>(`/admin/courses/${encodeURIComponent(course)}/assistant`, { method: 'PUT', body: JSON.stringify(settings), token }),
    coursePgn: (slug: string, token: string) => apiFetch<{ pgn: string }>(`/admin/courses/pgn/${encodeURIComponent(slug)}`, { token }),
    renewPreviewLink: (course: string, token: string) =>
      apiFetch<unknown>(`/admin/courses/${encodeURIComponent(course)}/preview-link`, { method: 'POST', token }),
    sales: (token: string) => apiFetch<SalesPage>('/admin/sales', { token }),
    sendSaleCode: (sale: SaleKey & { email: string }, token: string) =>
      apiFetch<void>('/admin/sales/send-code', { method: 'POST', body: JSON.stringify(sale), token, timeoutMs: OUTSIDE_TIMEOUT_MS }),
    linkProduct: (product: SalesPage['products'][number], token: string) =>
      apiFetch<{ delivered: number }>('/admin/sales/products', { method: 'PUT', body: JSON.stringify(product), token, timeoutMs: OUTSIDE_TIMEOUT_MS }),
    unlinkProduct: ({ platform, productId }: Pick<SaleKey, 'platform' | 'productId'>, token: string) =>
      apiFetch<void>(`/admin/sales/products?${new URLSearchParams({ platform, productId }).toString()}`, { method: 'DELETE', token }),
    checkout: (token: string) => apiFetch<AdminCheckout>('/admin/checkout', { token }),
    checkoutPrices: (token: string) => apiFetch<AdminPrice[]>('/admin/checkout/prices', { token }),
    savePrice: (course: string, price: CoursePriceInput & { delivered: boolean }, token: string) =>
      apiFetch<void>(`/admin/checkout/prices/${encodeURIComponent(course)}`, { method: 'PUT', body: JSON.stringify(price), token }),
    removePrice: (course: string, token: string) => apiFetch<void>(`/admin/checkout/prices/${encodeURIComponent(course)}`, { method: 'DELETE', token }),
    callOffPresale: (course: string, agreed: PresaleTally, token: string) =>
      apiFetch<void>(`/admin/checkout/presales/${encodeURIComponent(course)}/call-off`, { method: 'POST', body: JSON.stringify(agreed), token }),
    tellBuyers: (course: string, unsure: boolean, token: string) =>
      apiFetch<void>(`/admin/checkout/presales/${encodeURIComponent(course)}/tell-buyers`, { method: 'POST', body: JSON.stringify({ unsure }), token }),
    retryReturns: (token: string) => apiFetch<{ retried: number }>('/admin/checkout/returns/retry', { method: 'POST', token }),
    errors: (token: string) => apiFetch<AppErrorList>('/admin/errors', { token }),
    solveError: (id: string, token: string) => apiFetch<void>(`/admin/errors/${encodeURIComponent(id)}/solve`, { method: 'POST', token }),
    metrics: (days: MetricsPeriod, token: string) => apiFetch<ProductMetrics>(`/admin/metrics?days=${days}`, { token }),
    courseLadders: (days: MetricsPeriod, token: string) => apiFetch<CourseLadder[]>(`/admin/metrics/courses?days=${days}`, { token }),
    courseRequests: (token: string) => apiFetch<CourseRequestRanking[]>('/admin/course-requests', { token }),
    generateCodes: (
      input: { course: string; count: number; maxUses: number; expiresAt?: string; note?: string },
      token: string,
    ) => apiFetch<{ code: string }[]>('/admin/access-codes', { method: 'POST', body: JSON.stringify(input), token }),
    listCodes: (course: string, token: string) =>
      apiFetch<AccessCodeRow[]>(`/admin/access-codes?${new URLSearchParams({ course }).toString()}`, { token }),
    setMode: (course: string, mode: AccessMode, freeLessonCount: number, token: string) =>
      apiFetch<unknown>(`/admin/courses/${encodeURIComponent(course)}/access`, {
        method: 'PATCH',
        body: JSON.stringify({ mode, freeLessonCount }),
        token,
      }),
    grant: (email: string, course: string, token: string) =>
      apiFetch<unknown>('/admin/course-access', { method: 'PUT', body: JSON.stringify({ email, course }), token }),
    revoke: (email: string, course: string, token: string) =>
      apiFetch<void>(`/admin/course-access?${new URLSearchParams({ email, course }).toString()}`, { method: 'DELETE', token }),
  },
  progress: {
    complete: (exerciseId: string, attempt: PracticeAttempt & PracticeDetail, token: string, attemptId?: string) =>
      apiFetch<ExerciseCompletion>(`/progress/${exerciseId}`, {
        method: 'POST',
        body: JSON.stringify({ ...attempt, attemptId }),
        token,
        timeoutMs: LONG_WRITE_TIMEOUT_MS,
      }),
    dueReviews: (token: string) => apiFetch<DueReview[]>('/progress/reviews/due', { token }),
    completedLessons: (openingId: string, token: string) =>
      apiFetch<string[]>(`/progress/openings/${openingId}/completed-lessons`, { token }),
    // The options only matter to who reads `continueLesson` (see deskOptions).
    profile: (token: string, { skipRules, locale }: { skipRules?: boolean; locale?: Language } = {}) => {
      const query = new URLSearchParams({ ...(skipRules && { skip: 'rules' }), ...(locale && { locale }) }).toString()
      return apiFetch<UserProfile>(`/progress/profile${query && `?${query}`}`, { token })
    },
    // The boards of the courses already started, and what today moved.
    notebooks: (token: string) => apiFetch<Notebook[]>('/progress/notebooks', { token }),
    day: (token: string) => apiFetch<StudyDayReport>('/progress/day', { token }),
    // The strength and the marks of the profile.
    record: (token: string) => apiFetch<StudentRecord>('/progress/record', { token }),
    today: (token: string) => apiFetch<ShellSummary>('/progress/today', { token }),
    finishPomodoro: (startedAt: string, endedAt: string, token: string) =>
      apiFetch<PomodoroOutcome>('/progress/pomodoro', { method: 'POST', body: JSON.stringify({ startedAt, endedAt }), token }),
  },
  sparring: {
    starts: (token: string) => apiFetch<SparringCourse[]>('/sparring/starts', { token }),
    opponent: (token: string) => apiFetch<NextOpponent>('/sparring/opponent', { token }),
    record: (game: SparringReport, token: string) =>
      apiFetch<SparringReward>('/sparring/games', { method: 'POST', body: JSON.stringify(game), token }),
    review: (gameId: string, token: string) =>
      apiFetch<SparringReward>(`/sparring/games/${encodeURIComponent(gameId)}/review`, { method: 'POST', token }),
  },
  reminders: {
    // No session: the signed token from the e-mail link is the proof. It only turns them off;
    // back on is from the profile.
    unsubscribe: (token: string) =>
      apiFetch<void>('/reminders/unsubscribe', { method: 'POST', body: JSON.stringify({ token }) }),
    preference: (token: string) => apiFetch<{ enabled: boolean; ask: boolean }>('/reminders/preference', { token }),
    setPreference: (enabled: boolean, token: string) =>
      apiFetch<{ enabled: boolean }>('/reminders/preference', { method: 'PUT', body: JSON.stringify({ enabled }), token }),
  },
  account: {
    // Handed over as it comes: only the student reads it.
    data: (token: string) => apiFetch<unknown>('/account/data', { token }),
    delete: (password: string, token: string) =>
      apiFetch<void>('/account/delete', { method: 'POST', body: JSON.stringify({ password }), token, timeoutMs: LONG_WRITE_TIMEOUT_MS }),
  },
  auth: {
    register: (email: string, password: string, name?: string, guestToken?: string) =>
      apiFetch<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, name }),
        headers: asGuest(guestToken),
      }),
    login: (email: string, password: string, guestToken?: string) =>
      apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
        headers: asGuest(guestToken),
      }),
    // Always the same answer, account or not.
    forgotPassword: (email: string, language: Language) =>
      apiFetch<{ ok: true }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email, language }),
      }),
    resetPassword: (token: string, password: string) =>
      apiFetch<void>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      }),
    guest: () => apiFetch<AuthResponse>('/auth/guest', { method: 'POST' }),
    updateProfile: (styleArchetype: string, token: string) =>
      apiFetch<ApiUser>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ styleArchetype }),
        token,
      }),
    me: (token: string) => apiFetch<ApiUser>('/auth/me', { token }),
  },
  assistant: {
    ask: askAssistant,
  },
  ingestor: {
    study: (dto: IngestStudyInput, token: string) =>
      apiFetch<{ id: string; name: string }>('/ingestor/study', {
        method: 'POST',
        body: JSON.stringify(dto),
        token,
        timeoutMs: IMPORT_TIMEOUT_MS,
      }),
  },
}

export interface IngestStudyInput {
  url: string
  openingName?: string
  chapterLimit?: number
  specificChapter?: number
  useAuthorComments?: boolean
  authored?: boolean
  styleTags?: string[]
}

