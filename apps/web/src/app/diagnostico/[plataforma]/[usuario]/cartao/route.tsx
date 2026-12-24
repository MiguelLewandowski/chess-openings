import { LOCKUP_WIDTH } from '@/components/ui/brand-paths'
import type { ReactElement } from 'react'
import { ImageResponse } from 'next/og'
import type { DiagnosisLead, OpeningDiagnosis, OpeningStat } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { PLATFORM_LABEL, colorLabel, openingTitle, parseDiagnosisParams, percent } from '@/lib/diagnosis'
import { diagnosisPath, formatPoints, marginPoints, pointsText } from '@/lib/diagnosis-visual'
import { diagramOf, expectation, headline, verdictSentence, type Diagram } from '@/lib/diagnosis-reading'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { getI18n } from '@/i18n/server'
import { format, formatNumber } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { siteUrl } from '@/lib/site-metadata'
import { footerLayout, shortLink, textWidth, titleSize } from '@/lib/card-footer'
import { cardDiagnosis } from '@/lib/card-diagnosis'
import { dataUri, fromPublic, ogFonts, ogPieces } from '@/lib/og-assets'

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

// The renderer trims spaces at the edges of each <span>: keep them as no-break spaces.
const keepEdges = (text: string) => text.replace(/^ | $/g, '\u00a0')

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

async function boardImage(diagram: Pick<Diagram, 'fen' | 'line' | 'orientation' | 'leaves'>, size: number): Promise<string> {
  const pieceArt = await ogPieces()
  const svg = annotatedBoardSvg({
    fen: diagram.fen,
    size,
    label: diagram.line,
    orientation: diagram.orientation,
    played: diagram.leaves?.played,
    course: diagram.leaves?.course,
    pieceArt,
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
  // The diagnosis in the API's memory, else a new one (the API restarted since the link was
  // shared); generic only when the platform fails or the cards' budget is spent.
  // The card speaks the language of its link (the proxy sets it from /en/..., /es/...).
  const { t, locale } = await getI18n()
  const { diagnosis, cacheControl } = await cardDiagnosis({
    cached: () => apiClient.diagnosis.cached(query.platform, query.username, locale),
    compute: () => apiClient.diagnosis.forCard(query.platform, query.username, locale),
  })
  const link = printedLink(request, localizedPath(diagnosisPath(query.platform, query.username), locale))
  const homeLink = printedLink(request, localizedPath('/diagnostico', locale))

  const lead = diagnosis?.lead ?? null
  const boardSize = portrait ? PORTRAIT_BOARD : 534
  const logo = dataUri(await fromPublic('brand', 'casa-philidor-papel.svg'))
  const shared = { logo, username: query.username, platform: PLATFORM_LABEL[query.platform], t: t.diagnosis }

  let card: ReactElement
  if (diagnosis && lead) {
    const diagram = diagramOf(lead, t.diagnosis, locale)
    const props: CardProps = { ...shared, diagnosis, lead, diagram, board: await boardImage(diagram, boardSize), link, locale }
    card = portrait ? <Portrait {...props} /> : <Landscape {...props} />
  } else {
    const start = { fen: START_FEN, line: '', orientation: 'white', leaves: null } as const
    const props: GenericProps = { ...shared, board: await boardImage(start, portrait ? GENERIC_PORTRAIT_BOARD : boardSize), link: homeLink }
    card = portrait ? <GenericPortrait {...props} /> : <GenericLandscape {...props} />
  }

  return new ImageResponse(card, {
    width: portrait ? 1080 : 1200,
    height: portrait ? 1350 : 630,
    fonts: await ogFonts(),
    headers: { 'Cache-Control': cacheControl },
  })
}

interface CardProps {
  logo: string
  diagnosis: OpeningDiagnosis
  lead: DiagnosisLead
  diagram: Diagram
  board: string
  username: string
  platform: string
  link: string
  t: DiagnosisText
  locale: Locale
}

const LOGO_RATIO = LOCKUP_WIDTH / 256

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

/** A sentence with {played} and {course} set apart. */
function Moves({ template, played, course }: { template: string; played: string; course: string }) {
  return (
    <>
      {template.split(/(\{played\}|\{course\})/).map((piece, i) => {
        if (piece === '{played}') return <span key={i} style={{ color: C.ink, fontWeight: 600 }}>{played}</span>
        if (piece === '{course}') return <span key={i} style={{ color: C.green, fontWeight: 600 }}>{course}</span>
        return <span key={i}>{keepEdges(piece)}</span>
      })}
    </>
  )
}

// Color is a claim: only a gap beyond luck gets one.
const VERDICT_COLOR = { below: C.loss, above: C.green, chance: C.ink } as const

/** The dimension line: 0–100% of the points, what was made, what the ratings predicted, the 95% band. */
function Ruler({ stat, width, compact, t, locale }: { stat: OpeningStat; width: number; compact: boolean; t: DiagnosisText; locale: Locale }) {
  const x = (share: number) => width * Math.max(0, Math.min(1, share))
  const low = x(stat.score - stat.marginOfError)
  const color = VERDICT_COLOR[stat.verdict]
  const abs = (style: Record<string, string | number>) => ({ position: 'absolute' as const, display: 'flex', ...style })
  const key = (mark: ReactElement, text: string) => (
    <div style={{ display: 'flex', alignItems: 'center', marginRight: 26 }}>
      {mark}
      <span style={{ marginLeft: 9 }}>{text}</span>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width }}>
      <div style={{ position: 'relative', display: 'flex', width, height: 48 }}>
        <div style={abs({ left: low, top: 14, width: x(stat.score + stat.marginOfError) - low, height: 20, background: C.band })} />
        <div style={abs({ left: 0, top: 24, width, height: 1, background: C.ink3 })} />
        {[0, 0.25, 0.5, 0.75, 1].map((share) => (
          <div key={share} style={abs({ left: Math.min(x(share), width - 1), top: 17, width: 1, height: 14, background: C.ink3 })} />
        ))}
        <div style={abs({ left: x(stat.expectedScore) - 3, top: 0, width: 6, height: 48, background: C.paper, border: `1px solid ${C.ink}` })} />
        <div style={abs({ left: x(stat.score) - 3, top: 0, width: 6, height: 48, background: color })} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 12, fontSize: compact ? 22 : 27, color: C.ink2 }}>
        {key(<div style={{ width: 6, height: 22, background: color }} />, format(t.visual.rulerScored, { score: percent(locale, stat.score) }))}
        {key(<div style={{ width: 6, height: 22, border: `1px solid ${C.ink}` }} />, format(t.visual.rulerExpected, { expected: percent(locale, stat.expectedScore) }))}
        {key(<div style={{ width: 26, height: 15, background: C.band }} />, format(t.visual.rulerMargin, { margin: pointsText(marginPoints(stat), t, locale) }))}
      </div>
    </div>
  )
}

function footnotes(diagnosis: OpeningDiagnosis, skip: OpeningStat, limit: number) {
  return diagnosis.openings
    .filter((o) => o.family !== skip.family || o.color !== skip.color)
    .slice(0, limit)
}

function Portrait({ logo, diagnosis, lead, diagram, board, username, platform, link, t, locale }: CardProps) {
  const v = t.visual
  const stat = lead.opening
  const who = format(v.whoGames, { count: formatNumber(locale, diagnosis.gamesAnalyzed), platform })
  const title = headline(lead, t, locale)
  const notes = footnotes(diagnosis, stat, 4)
  const { leaves } = diagram

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', background: C.paper, color: C.ink, fontFamily: 'Garamond' }}>
      <div style={{ position: 'absolute', left: 72, right: 72, top: 64, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Logo src={logo} height={34} />
        <Who username={username} text={who} size={24} />
      </div>
      <div style={{ position: 'absolute', left: 72, right: 72, top: 136, display: 'flex', fontSize: titleSize(title, 936, TITLE_ROOM, TITLE_SIZES), fontWeight: 500, lineHeight: 1.04, letterSpacing: -1 }}>
        {title}
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={board} width={PORTRAIT_BOARD} height={PORTRAIT_BOARD} alt="" style={{ position: 'absolute', left: 72, top: 356 }} />
      <div style={{ position: 'absolute', left: NOTES_LEFT, top: 356, width: 1008 - NOTES_LEFT, display: 'flex', flexDirection: 'column' }}>
        {diagram.line && (
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 600, paddingBottom: 22, marginBottom: 30, borderBottom: `1px solid ${C.rule}` }}>{diagram.line}</div>
        )}
        {!leaves && (
          <div style={{ display: 'flex', fontSize: 27, lineHeight: 1.3, color: C.ink2 }}>
            {`${expectation(lead, t, locale)} ${verdictSentence(stat, diagnosis.minGames, t, locale)}`}
          </div>
        )}
        {leaves && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', fontSize: 25, lineHeight: 1.25, color: C.ink2 }}>
              <span style={{ fontSize: 34, fontWeight: 600, color: C.ink }}>{leaves.played.label}</span>
              <span>{leaves.notePlayed}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', fontSize: 25, lineHeight: 1.25, color: C.ink2, marginTop: 34 }}>
              <span style={{ fontSize: 34, fontWeight: 600, color: C.green }}>{leaves.course.label}</span>
              <span>{leaves.noteCourse}</span>
            </div>
          </>
        )}
      </div>

      <div style={{ position: 'absolute', left: 72, top: 356 + PORTRAIT_BOARD + 48, display: 'flex' }}>
        <Ruler stat={stat} width={936} compact={false} t={t} locale={locale} />
      </div>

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
                    <span key={k} style={{ fontWeight: 600, color: VERDICT_COLOR[o.verdict] }}>{formatPoints(o.pointsDiff, locale, { signed: true })}</span>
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

function Landscape({ logo, lead, diagram, board, username, platform, t, locale }: CardProps) {
  const { leaves } = diagram

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: C.paper, color: C.ink, fontFamily: 'Garamond' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={board} width={534} height={534} alt="" style={{ position: 'absolute', left: 48, top: 48 }} />
      <div style={{ position: 'absolute', left: 618, right: 56, top: 54, bottom: 44, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Logo src={logo} height={28} />
          <Who username={username} text={platform} size={20} />
        </div>
        <div style={{ display: 'flex', marginTop: 34, fontSize: 52, fontWeight: 500, lineHeight: 1.06, letterSpacing: -0.6 }}>{headline(lead, t, locale)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 18, fontSize: 24, lineHeight: 1.3, color: C.ink2 }}>
          {leaves ? <Moves template={leaves.lede} played={leaves.played.label} course={leaves.course.label} /> : expectation(lead, t, locale)}
        </div>
        <div style={{ display: 'flex', marginTop: 'auto' }}>
          <Ruler stat={lead.opening} width={526} compact t={t} locale={locale} />
        </div>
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
