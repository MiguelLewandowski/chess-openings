import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { OpeningDiagnosis, OpeningStat } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { PLATFORM_LABEL, colorLabel, fenAfterMoves, numberedLine, openingTitle, parseDiagnosisParams, percent } from '@/lib/diagnosis'
import { chooseHighlight, diagnosisPath, formatPoints, marginPoints, pointsText } from '@/lib/diagnosis-visual'
import { lessonOf, type Lesson } from '@/lib/diagnosis-lesson'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { siteUrl } from '@/lib/site-metadata'
import { footerLayout, shortLink } from '@/lib/card-footer'

// The share card in direction A ("editorial lab"), drawn on the server: portrait for Instagram
// (1080x1350), landscape for link previews (1200x630). Always the light palette of the kit: an
// image does not follow the viewer's theme.
// Portrait geometry. The board leaves room under the ruler for the footnotes and a footer
// that may take two lines (a production address is long).
const PORTRAIT_BOARD = 580
const NOTES_LEFT = 72 + PORTRAIT_BOARD + 30

const C = {
  paper: '#fbfbfa',
  ink: '#16181d',
  ink2: '#4a4d55',
  ink3: '#85878d',
  rule: '#d8d4ca',
  green: '#0f8460',
  loss: '#a8402e',
  band: '#e7e2d6',
}

type DiagnosisText = Messages['diagnosis']

// Next's standalone server runs from apps/web, so these paths hold in production too. The
// fonts are static OFL files (the app's own are variable woff2, which the renderer does not read).
const fromPublic = (...parts: string[]) => readFile(join(process.cwd(), 'public', ...parts))

async function fonts() {
  const [regular, medium, semibold, italic] = await Promise.all([
    fromPublic('fonts', 'og', 'eb-garamond-latin-400-normal.woff'),
    fromPublic('fonts', 'og', 'eb-garamond-latin-500-normal.woff'),
    fromPublic('fonts', 'og', 'eb-garamond-latin-600-normal.woff'),
    fromPublic('fonts', 'og', 'eb-garamond-latin-400-italic.woff'),
  ])
  return [
    { name: 'Garamond', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Garamond', data: medium, weight: 500 as const, style: 'normal' as const },
    { name: 'Garamond', data: semibold, weight: 600 as const, style: 'normal' as const },
    { name: 'Garamond', data: italic, weight: 400 as const, style: 'italic' as const },
  ]
}

// The renderer trims spaces at the edges of each <span>: keep them as no-break spaces.
const keepEdges = (text: string) => text.replace(/^ | $/g, '\u00a0')

const dataUri = (svg: string | Buffer) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

// What the diagram shows: the lesson (the move where the player leaves the course), or, with
// no course to compare with, just the position the player's games usually reach.
interface Diagram {
  fen: string
  line: string
  played?: { from: string; to: string }
  course?: { from: string; to: string }
}

async function boardImage(diagram: Diagram, size: number): Promise<string> {
  const roles = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']
  const pieces = new Map<string, string>()
  await Promise.all(
    (['w', 'b'] as const).flatMap((color) =>
      roles.map(async (role) => pieces.set(`${color}${role}`, dataUri(await fromPublic('pieces', 'cburnett', `${color}${role}.svg`)))),
    ),
  )
  const svg = annotatedBoardSvg({
    fen: diagram.fen,
    size,
    label: diagram.line,
    played: diagram.played,
    course: diagram.course,
    pieceHref: (color, role) => pieces.get(`${color}${role}`) ?? '',
    coords: false,
  })
  return dataUri(svg)
}

// The address printed on the card: host and path only ("app.example.com/diagnostico/...").
function printedLink(request: Request, path: string): string {
  return shortLink((siteUrl() ?? new URL(request.url)).toString(), path)
}

type Params = Promise<{ plataforma: string; usuario: string }>

export async function GET(request: Request, { params }: { params: Params }) {
  const { plataforma, usuario } = await params
  const query = parseDiagnosisParams({ plataforma, usuario: decodeURIComponent(usuario) })
  if (!query) return new Response('Diagnóstico inválido', { status: 404 })

  const portrait = new URL(request.url).searchParams.get('formato') === 'retrato'
  // Only the diagnosis already computed: a card (or a preview robot) never spends a diagnosis.
  // Without one in memory the card comes out generic.
  const cached = await apiClient.diagnosis.cached(query.platform, query.username)
  const diagnosis = cached && cached.gamesAnalyzed > 0 ? cached : null
  // The card speaks the language of its link (the proxy sets it from /en/..., /es/...).
  const { t, locale } = await getI18n()
  const link = printedLink(request, localizedPath(diagnosisPath(query.platform, query.username), locale))

  const lead = diagnosis?.weaknesses[0]
  const lesson = lead ? lessonOf(lead, t.diagnosis, locale) : null
  const typicalLine = lead?.typicalLine ?? []
  const diagram: Diagram | null = lesson
    ? lesson
    : typicalLine.length > 0
      ? { fen: fenAfterMoves(typicalLine), line: numberedLine(typicalLine, locale) }
      : null
  const board = diagram ? await boardImage(diagram, portrait ? PORTRAIT_BOARD : 534) : null
  const logo = dataUri(await fromPublic('brand', 'casa-philidor-claro.svg'))
  const props: CardProps = { logo, diagnosis, lesson, board, boardLine: diagram?.line ?? null, username: query.username, platform: PLATFORM_LABEL[query.platform], link, t: t.diagnosis, locale }

  return new ImageResponse(portrait ? <Portrait {...props} /> : <Landscape {...props} />, {
    width: portrait ? 1080 : 1200,
    height: portrait ? 1350 : 630,
    fonts: await fonts(),
    headers: { 'Cache-Control': diagnosis ? 'public, max-age=600' : 'no-store' },
  })
}

interface CardProps {
  logo: string
  diagnosis: OpeningDiagnosis | null
  lesson: Lesson | null
  board: string | null
  boardLine: string | null
  username: string
  platform: string
  link: string
  t: DiagnosisText
  locale: Locale
}

const LOGO_RATIO = 1186.56 / 256

// The logo of the kit: paths only, no text for the renderer to miss.
function Logo({ src, height }: { src: string; height: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={height * LOGO_RATIO} height={height} alt="Casa Philidor" />
}

function Who({ username, text, size }: { username: string; text: string; size: number }) {
  return (
    <div style={{ display: 'flex', fontSize: size, color: C.ink2 }}>
      <span style={{ fontWeight: 600, color: C.ink }}>{username}</span>
      <span style={{ fontStyle: 'italic' }}>{`, ${text}`}</span>
    </div>
  )
}

/** A sentence with {played} and {course} set in their colors. */
function Moves({ template, lesson }: { template: string; lesson: Lesson }) {
  return (
    <>
      {template.split(/(\{played\}|\{course\})/).map((piece, i) => {
        if (piece === '{played}') return <span key={i} style={{ color: C.loss, fontWeight: 600 }}>{lesson.played.label}</span>
        if (piece === '{course}') return <span key={i} style={{ color: C.green, fontWeight: 600 }}>{lesson.course.label}</span>
        return <span key={i}>{keepEdges(piece)}</span>
      })}
    </>
  )
}

/** The dimension line: 0–100% of the points, what was made, what the ratings predicted, the 95% band. */
function Ruler({ stat, width, compact, t, locale }: { stat: OpeningStat; width: number; compact: boolean; t: DiagnosisText; locale: Locale }) {
  const x = (p: number) => 8 + ((width - 16) * Math.max(0, Math.min(100, p))) / 100
  const score = stat.score * 100
  const expected = stat.expectedScore * 100
  const band = (marginPoints(stat) / stat.games) * 100
  const left = Math.min(score, expected)
  const right = Math.max(score, expected)
  const y = compact ? 66 : 80
  const fs = compact ? 22 : 26
  const color = stat.pointsDiff < 0 ? C.loss : C.green
  const scored = format(t.visual.rulerScored, { score: percent(locale, stat.score) })
  const predicted = format(compact ? t.visual.rulerExpectedShort : t.visual.rulerExpected, { expected: percent(locale, stat.expectedScore) })
  const margin = pointsText(marginPoints(stat), t, locale)
  const bandText = compact
    ? format(t.visual.rulerBandShort, { margin })
    : format(t.visual.rulerBand, { margin, games: plural(locale, stat.games, t.sentences.games) })
  const abs = (style: Record<string, string | number>) => ({ position: 'absolute' as const, display: 'flex', ...style })

  return (
    <div style={{ position: 'relative', display: 'flex', width, height: compact ? 140 : 150 }}>
      <div style={abs({ left: x(score - band), top: y - 9, width: x(score + band) - x(score - band), height: 18, background: C.band })} />
      <div style={abs({ left: x(0), top: y, width: x(100) - x(0), height: 1, background: C.ink3 })} />
      {Array.from({ length: 11 }, (_, i) => i * 10).map((p) => (
        <div key={p} style={abs({ left: x(p), top: y - (p % 50 ? 4 : 8), width: 1, height: p % 50 ? 8 : 16, background: C.ink3 })} />
      ))}
      <div style={abs({ left: x(score) - 1.5, top: y - 30, width: 3, height: 42, background: color })} />
      <div style={abs({ left: x(expected) - 1.5, top: y - 30, width: 3, height: 42, background: C.ink })} />
      <div style={abs({ left: x(left) + 4, top: y - 22, width: Math.max(0, x(right) - x(left) - 8), height: 1, background: C.ink })} />
      <div style={abs({ left: (x(left) + x(right)) / 2 - 200, top: y - 34 - (fs + 6), width: 400, justifyContent: 'center', fontSize: fs + 6, fontWeight: 600, color })}>
        {pointsText(stat.pointsDiff, t, locale, { signed: true })}
      </div>
      <div style={abs({ left: x(left) - 8 - 320, top: y + 12, width: 320, justifyContent: 'flex-end', fontSize: fs - 2, fontStyle: 'italic', color: C.ink2 })}>
        {score <= expected ? scored : predicted}
      </div>
      <div style={abs({ left: x(right) + 8, top: y + 12, width: 360, fontSize: fs - 2, fontStyle: 'italic', color: C.ink2 })}>
        {score <= expected ? predicted : scored}
      </div>
      <div style={abs({ left: Math.max(0, x(Math.min(score - band, left))), top: y + (compact ? 42 : 46), fontSize: compact ? 18 : 21, fontStyle: 'italic', color: C.ink3 })}>
        {bandText}
      </div>
    </div>
  )
}

function footnotes(diagnosis: OpeningDiagnosis, skip: OpeningStat | null, limit: number) {
  return diagnosis.openings
    .filter((o) => !skip || o.family !== skip.family || o.color !== skip.color)
    .sort((a, b) => Math.abs(b.pointsDiff) - Math.abs(a.pointsDiff))
    .slice(0, limit)
}

function Portrait({ logo, diagnosis, lesson, board, boardLine, username, platform, link, t, locale }: CardProps) {
  const v = t.visual
  const highlight = diagnosis ? chooseHighlight(diagnosis, t, locale) : null
  const stat = (lesson && diagnosis?.weaknesses[0]) || highlight?.stat || null
  const who = diagnosis ? format(v.whoGames, { count: formatNumber(locale, diagnosis.gamesAnalyzed), platform }) : platform
  const title = lesson?.title ?? highlight?.sentence ?? format(v.cardFallback, { username })
  const notes = diagnosis ? footnotes(diagnosis, stat, 4) : []
  const counts = lesson && diagnosis?.weaknesses[0] ? { count: diagnosis.weaknesses[0].course?.deviation?.games ?? 0, games: diagnosis.weaknesses[0].games } : null

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', background: C.paper, color: C.ink, fontFamily: 'Garamond' }}>
      <div style={{ position: 'absolute', left: 72, right: 72, top: 64, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Logo src={logo} height={34} />
        <Who username={username} text={who} size={24} />
      </div>
      <div style={{ position: 'absolute', left: 72, right: 72, top: 136, display: 'flex', fontSize: 76, fontWeight: 500, lineHeight: 1.04, letterSpacing: -1 }}>
        {title}
      </div>

      {lesson && board && counts && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={board} width={PORTRAIT_BOARD} height={PORTRAIT_BOARD} alt="" style={{ position: 'absolute', left: 72, top: 356 }} />
          <div style={{ position: 'absolute', left: NOTES_LEFT, top: 356, width: 1008 - NOTES_LEFT, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 600, paddingBottom: 22, marginBottom: 30, borderBottom: `1px solid ${C.rule}` }}>{lesson.line}</div>
            <div style={{ display: 'flex', flexDirection: 'column', fontSize: 25, lineHeight: 1.25, color: C.ink2 }}>
              <span style={{ fontSize: 34, fontWeight: 600, color: C.loss }}>{lesson.played.label}</span>
              <span>{lesson.notePlayed}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', fontSize: 25, lineHeight: 1.25, color: C.ink2, marginTop: 34 }}>
              <span style={{ fontSize: 34, fontWeight: 600, color: C.green }}>{lesson.course.label}</span>
              <span>{lesson.noteCourse}</span>
            </div>
          </div>
          <div style={{ position: 'absolute', left: NOTES_LEFT, top: 356 + PORTRAIT_BOARD - 70, width: 1008 - NOTES_LEFT, display: 'flex', fontSize: 21, lineHeight: 1.3, fontStyle: 'italic', color: C.ink3 }}>
            {`${v.cardCaption} ${lesson.sideToMove === 'white' ? v.toMoveWhite : v.toMoveBlack}`}
          </div>
        </>
      )}

      {!lesson && board && boardLine && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={board} width={PORTRAIT_BOARD} height={PORTRAIT_BOARD} alt="" style={{ position: 'absolute', left: 72, top: 356 }} />
          <div style={{ position: 'absolute', left: NOTES_LEFT, top: 356, width: 1008 - NOTES_LEFT, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 600, paddingBottom: 22, marginBottom: 24, borderBottom: `1px solid ${C.rule}` }}>{boardLine}</div>
            <div style={{ display: 'flex', fontSize: 23, lineHeight: 1.3, fontStyle: 'italic', color: C.ink3 }}>{t.result.typicalPosition.replace(/:\s*$/, '.')}</div>
          </div>
        </>
      )}

      {stat && (
        <div style={{ position: 'absolute', left: 72, top: board ? 356 + PORTRAIT_BOARD + 24 : 420, display: 'flex' }}>
          <Ruler stat={stat} width={936} compact={false} t={t} locale={locale} />
        </div>
      )}

      {/* Footnotes and footer stand on the bottom edge as one column with a fixed gap, so a
          footer that breaks in two lines pushes the notes up instead of running into them. */}
      <div style={{ position: 'absolute', left: 72, right: 72, bottom: 34, display: 'flex', flexDirection: 'column' }}>
        {notes.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', borderTop: `1px solid ${C.rule}`, paddingTop: 16, marginBottom: 28 }}>
            {notes.map((o, i) => (
              <div key={`${o.family}-${o.color}`} style={{ display: 'flex', width: '50%', paddingRight: 16, fontSize: 20, lineHeight: 1.4, color: C.ink2 }}>
                <span style={{ fontSize: 13, color: C.ink3, marginRight: 4 }}>{i + 1}</span>
                {v.footnote.split(/(\{points\})/).map((piece, k) =>
                  piece === '{points}' ? (
                    <span key={k} style={{ fontWeight: 600, color: o.pointsDiff < 0 ? C.loss : C.green }}>{formatPoints(o.pointsDiff, locale, { signed: true })}</span>
                  ) : (
                    <span key={k}>
                      {keepEdges(format(piece, { opening: openingTitle(o.family, o.color, t.sentences, locale), color: colorLabel(o.color, t.sentences), count: formatNumber(locale, o.games) }))}
                    </span>
                  ),
                )}
              </div>
            ))}
          </div>
        )}
        <Footer left={v.cardFootLeft} right={format(v.cardFootRight, { link })} width={936} />
      </div>
    </div>
  )
}

// One line when both texts fit; otherwise the link goes to a line of its own, smaller if needed.
function Footer({ left, right, width }: { left: string; right: string; width: number }) {
  const { stacked, rightSize } = footerLayout(left, right, width, 22)
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: stacked ? 'column' : 'row',
        justifyContent: 'space-between',
        alignItems: stacked ? 'flex-start' : 'baseline',
        fontStyle: 'italic',
        color: C.ink2,
      }}
    >
      <span style={{ fontSize: 22 }}>{left}</span>
      <span style={{ fontSize: rightSize, marginTop: stacked ? 4 : 0 }}>{right}</span>
    </div>
  )
}

function Landscape({ logo, diagnosis, lesson, board, username, platform, t, locale }: CardProps) {
  const v = t.visual
  const highlight = diagnosis ? chooseHighlight(diagnosis, t, locale) : null
  const stat = (lesson && diagnosis?.weaknesses[0]) || highlight?.stat || null
  const title = lesson?.title ?? highlight?.sentence ?? format(v.cardFallback, { username })
  const lead = diagnosis?.weaknesses[0]

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: C.paper, color: C.ink, fontFamily: 'Garamond' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {board && <img src={board} width={534} height={534} alt="" style={{ position: 'absolute', left: 48, top: 48 }} />}
      <div style={{ position: 'absolute', left: board ? 618 : 72, right: 56, top: 54, bottom: 44, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Logo src={logo} height={28} />
          <Who username={username} text={platform} size={20} />
        </div>
        <div style={{ display: 'flex', marginTop: 34, fontSize: board ? 60 : 64, fontWeight: 500, lineHeight: 1.04, letterSpacing: -0.8 }}>{title}</div>
        {lesson && lead && (
          <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 18, fontSize: 22, color: C.ink2 }}>
            <Moves template={format(v.cardLede, { count: lead.course?.deviation?.games ?? 0, games: lead.games })} lesson={lesson} />
          </div>
        )}
        {stat && (
          <div style={{ display: 'flex', marginTop: 'auto' }}>
            <Ruler stat={stat} width={board ? 526 : 1072} compact t={t} locale={locale} />
          </div>
        )}
      </div>
    </div>
  )
}
