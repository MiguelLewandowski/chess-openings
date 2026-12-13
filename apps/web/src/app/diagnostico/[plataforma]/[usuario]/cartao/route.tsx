import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { OpeningDiagnosis, OpeningStat } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { PLATFORM_LABEL, colorLabel, numberedLine, openingTitle, openingWith, parseDiagnosisParams, percent } from '@/lib/diagnosis'
import { chooseHighlight, diagnosisPath, formatPoints, marginPoints, pointsText } from '@/lib/diagnosis-visual'
import { lessonOf, moveLabel, type Lesson } from '@/lib/diagnosis-lesson'
import { cardBoard } from '@/lib/card-board'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { siteUrl } from '@/lib/site-metadata'
import { footerLayout, shortLink, textWidth, titleSize } from '@/lib/card-footer'
import { cardDiagnosis } from '@/lib/card-diagnosis'

// The share card in direction A ("editorial lab"), drawn on the server: portrait for Instagram
// (1080x1350), landscape for link previews (1200x630). Always the light palette of the kit: an
// image does not follow the viewer's theme.
// Portrait geometry. The board leaves room under the ruler for the footnotes and a footer
// that may take two lines (a production address is long).
const PORTRAIT_BOARD = 580
// The generic portrait card leaves room for a title of three lines (a long username) above the board.
const GENERIC_PORTRAIT_BOARD = 520
const GENERIC_PORTRAIT_TOP = 430
const NOTES_LEFT = 72 + PORTRAIT_BOARD + 30
// The title stands between y=136 and the board at y=356: a long headline gets a smaller size.
const TITLE_ROOM = 356 - 136 - 30
const TITLE_SIZES = [76, 68, 64, 60, 56]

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

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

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

// The board when there is no lesson (a strength, or no course to compare with): the position
// the games of the headline's opening usually reach, with the player's own move in green when
// the headline is a strength. The card keeps the same layout as the lesson's.
interface Figure {
  diagram: Diagram
  ownMove: string | null
  caption: string | null
}

function typicalFigure(diagnosis: OpeningDiagnosis, t: DiagnosisText, locale: Locale): Figure {
  const highlight = chooseHighlight(diagnosis, t, locale)
  const stat = highlight.stat ?? diagnosis.openings[0] ?? null
  const board = cardBoard(stat, { markOwnMove: highlight.kind === 'strength' })
  const caption =
    stat && board.source === 'typical'
      ? format(t.visual.cardCaptionTypical, { opening: openingWith(stat.family, stat.color, t.sentences, locale) })
      : board.source === 'defining'
        ? t.visual.cardCaptionDefining
        : null
  return {
    diagram: { fen: board.fen, line: numberedLine(board.line, locale), course: board.ownMove ?? undefined },
    ownMove: board.ownMove ? moveLabel(board.ownMove.ply, board.ownMove.san, locale, '') : null,
    caption,
  }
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
  // The diagnosis in the API's memory, else a new one (the API restarted since the link was
  // shared); generic only when the platform fails or the cards' budget is spent.
  const { diagnosis, cacheControl } = await cardDiagnosis({
    cached: () => apiClient.diagnosis.cached(query.platform, query.username),
    compute: () => apiClient.diagnosis.forCard(query.platform, query.username),
  })
  // The card speaks the language of its link (the proxy sets it from /en/..., /es/...).
  const { t, locale } = await getI18n()
  const link = printedLink(request, localizedPath(diagnosisPath(query.platform, query.username), locale))
  const homeLink = printedLink(request, localizedPath('/diagnostico', locale))

  const lead = diagnosis?.weaknesses[0]
  const lesson = lead ? lessonOf(lead, t.diagnosis, locale) : null
  const figure = diagnosis && !lesson ? typicalFigure(diagnosis, t.diagnosis, locale) : null
  const diagram: Diagram | null = lesson ?? figure?.diagram ?? null
  const boardSize = portrait ? PORTRAIT_BOARD : 534
  const board = diagram ? await boardImage(diagram, boardSize) : null
  const logo = dataUri(await fromPublic('brand', 'casa-philidor-claro.svg'))
  const props: CardProps = { logo, diagnosis, lesson, board, figure, username: query.username, platform: PLATFORM_LABEL[query.platform], link, t: t.diagnosis, locale }
  const generic: GenericProps | null = diagnosis
    ? null
    : { logo, board: await boardImage({ fen: START_FEN, line: '' }, portrait ? GENERIC_PORTRAIT_BOARD : boardSize), username: query.username, platform: props.platform, link: homeLink, t: t.diagnosis }
  const card = generic ? (
    portrait ? <GenericPortrait {...generic} /> : <GenericLandscape {...generic} />
  ) : portrait ? (
    <Portrait {...props} />
  ) : (
    <Landscape {...props} />
  )

  return new ImageResponse(card, {
    width: portrait ? 1080 : 1200,
    height: portrait ? 1350 : 630,
    fonts: await fonts(),
    headers: { 'Cache-Control': cacheControl },
  })
}

interface CardProps {
  logo: string
  diagnosis: OpeningDiagnosis | null
  lesson: Lesson | null
  board: string | null
  figure: Figure | null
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

function Portrait({ logo, diagnosis, lesson, board, figure, username, platform, link, t, locale }: CardProps) {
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
      <div style={{ position: 'absolute', left: 72, right: 72, top: 136, display: 'flex', fontSize: titleSize(title, 936, TITLE_ROOM, TITLE_SIZES), fontWeight: 500, lineHeight: 1.04, letterSpacing: -1 }}>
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

      {!lesson && board && figure && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={board} width={PORTRAIT_BOARD} height={PORTRAIT_BOARD} alt="" style={{ position: 'absolute', left: 72, top: 356 }} />
          <div style={{ position: 'absolute', left: NOTES_LEFT, top: 356, width: 1008 - NOTES_LEFT, display: 'flex', flexDirection: 'column' }}>
            {figure.diagram.line && (
              <div style={{ display: 'flex', fontSize: 30, fontWeight: 600, paddingBottom: 22, marginBottom: 30, borderBottom: `1px solid ${C.rule}` }}>{figure.diagram.line}</div>
            )}
            {figure.ownMove && (
              <div style={{ display: 'flex', flexDirection: 'column', fontSize: 25, lineHeight: 1.25, color: C.ink2 }}>
                <span style={{ fontSize: 34, fontWeight: 600, color: C.green }}>{figure.ownMove}</span>
                <span>{v.noteOwnMove}</span>
              </div>
            )}
          </div>
          {figure.caption && (
            <div style={{ position: 'absolute', left: NOTES_LEFT, top: 356 + PORTRAIT_BOARD - 70, width: 1008 - NOTES_LEFT, display: 'flex', fontSize: 21, lineHeight: 1.3, fontStyle: 'italic', color: C.ink3 }}>
              {figure.caption}
            </div>
          )}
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

interface GenericProps {
  logo: string
  board: string
  username: string
  platform: string
  link: string
  t: DiagnosisText
}

// No diagnosis to show (the platform failed, or too many cards at once): the question, the
// starting position faded, and the invitation to run one.
const FADED = 0.32

function Invite({ link, t, size, width }: { link: string; t: DiagnosisText; size: number; width: number }) {
  // A production address is long: shrink it until it fits the column (the renderer won't wrap a URL).
  const linkSize = Math.max(16, Math.min(size + 6, Math.floor((size + 6) * (width / textWidth(link, size + 6)))))
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <span style={{ fontSize: size, fontStyle: 'italic', color: C.ink2 }}>{t.visual.cardInvite}</span>
      <span style={{ fontSize: linkSize, fontWeight: 600, color: C.green, marginTop: 4 }}>{link}</span>
      <span style={{ fontSize: size - 4, lineHeight: 1.3, color: C.ink3, marginTop: 14 }}>{t.visual.cardInviteNote}</span>
    </div>
  )
}

function GenericLandscape({ logo, board, username, platform, link, t }: GenericProps) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: C.paper, color: C.ink, fontFamily: 'Garamond' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={board} width={534} height={534} alt="" style={{ position: 'absolute', left: 48, top: 48, opacity: FADED }} />
      <div style={{ position: 'absolute', left: 618, right: 56, top: 54, bottom: 44, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Logo src={logo} height={28} />
          <Who username={username} text={platform} size={20} />
        </div>
        <div style={{ display: 'flex', marginTop: 34, fontSize: 60, fontWeight: 500, lineHeight: 1.04, letterSpacing: -0.8 }}>
          {format(t.visual.cardFallback, { username })}
        </div>
        <div style={{ display: 'flex', marginTop: 'auto', paddingTop: 20, borderTop: `1px solid ${C.rule}` }}>
          <Invite link={link} t={t} size={22} width={526} />
        </div>
      </div>
    </div>
  )
}

function GenericPortrait({ logo, board, username, platform, link, t }: GenericProps) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', background: C.paper, color: C.ink, fontFamily: 'Garamond' }}>
      <div style={{ position: 'absolute', left: 72, right: 72, top: 64, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Logo src={logo} height={34} />
        <Who username={username} text={platform} size={24} />
      </div>
      <div style={{ position: 'absolute', left: 72, right: 72, top: 136, display: 'flex', fontSize: 76, fontWeight: 500, lineHeight: 1.04, letterSpacing: -1 }}>
        {format(t.visual.cardFallback, { username })}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={board} width={GENERIC_PORTRAIT_BOARD} height={GENERIC_PORTRAIT_BOARD} alt="" style={{ position: 'absolute', left: (1080 - GENERIC_PORTRAIT_BOARD) / 2, top: GENERIC_PORTRAIT_TOP, opacity: FADED }} />
      <div style={{ position: 'absolute', left: 72, top: GENERIC_PORTRAIT_TOP + GENERIC_PORTRAIT_BOARD + 44, width: 936, display: 'flex' }}>
        <Invite link={link} t={t} size={28} width={936} />
      </div>
      <div style={{ position: 'absolute', left: 72, right: 72, bottom: 34, display: 'flex', paddingTop: 16, borderTop: `1px solid ${C.rule}`, fontSize: 22, fontStyle: 'italic', color: C.ink2 }}>
        {t.visual.cardFootLeft}
      </div>
    </div>
  )
}
