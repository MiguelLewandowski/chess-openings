import { ImageResponse } from 'next/og'
import { isGuestEmail, type Notebook } from '@chess-openings/domain'
import { LOCKUP_WIDTH } from '@/components/ui/brand-paths'
import { apiClient } from '@/lib/api-client'
import { courseName } from '@/lib/course-name'
import { dataUri, fromPublic, ogFonts } from '@/lib/og-assets'
import { pawnBoardImage, pieceImage } from '@/lib/og-pawn-board'
import { OG_PALETTE, printedLink } from '@/lib/og-preview'
import { deskOptions } from '@/lib/trail'
import { getSession } from '@/lib/session'
import { byProgress, countNotebooks } from '@/lib/profile-notebook'
import { cleanCardName } from '@/lib/style-card'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import { countText } from '@/lib/pawn'
import { cookies } from 'next/headers'

// A page of the student's notebook as a picture to send to a friend (1080x1350): what is known by
// heart, the boards of the pawns and the house's sentence. Drawn for whoever is signed in and
// never cached; the first name is the only thing in it about the person.
const C = { ...OG_PALETTE, paper: '#fbf6ea', ruling: '#e2d4b8', margin: '#dda9a1', pen: '#23395b' }
const WIDTH = 1080
const HEIGHT = 1350
// Everything takes whole lines of the ruling, as on the page.
const LINE = 54
const LEFT = 168
const RIGHT = 60
const ROOM = WIDTH - LEFT - RIGHT
// The piece beside the house's sentence, when one board leaves the room.
const PIECE = 270
// "Les pions sont l'âme des échecs", in L'Analyse du jeu des échecs.
const SOURCE = 'Philidor, 1749'
const LOGO_RATIO = LOCKUP_WIDTH / 256

const lines = (height: number) => Math.ceil(height / LINE) * LINE

const SHEET = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
<rect width="${WIDTH}" height="${HEIGHT}" fill="${C.paper}"/>
${Array.from({ length: Math.ceil(HEIGHT / LINE) }, (_, i) => `<rect y="${i * LINE + 44}" width="${WIDTH}" height="1.5" fill="${C.ruling}"/>`).join('')}
<rect x="118" width="2" height="${HEIGHT}" fill="${C.margin}"/><rect x="125" width="2" height="${HEIGHT}" fill="${C.margin}"/>
${[150, 500, 850, 1200].map((y) => `<circle cx="58" cy="${y}" r="15" fill="${C.ruling}"/>`).join('')}
</svg>`

export async function GET(request: Request) {
  const session = await getSession()
  if (!session) return new Response(null, { status: 401 })
  const { t, locale } = await getI18n()
  const words = t.profile
  const [profile, notebooks] = await Promise.all([
    apiClient.progress.profile(session.apiToken, deskOptions(await cookies(), session.userId, locale)),
    apiClient.progress.notebooks(session.apiToken).then(byProgress),
  ])
  const [lead, second] = notebooks
  if (!lead) return new Response(null, { status: 404 })

  const name = isGuestEmail(profile.email) ? '' : cleanCardName(profile.name?.trim().split(/\s+/)[0])
  const title = name ? format(words.title, { name }) : words.guestTitle
  const { queens, onTheWay } = countNotebooks(notebooks)
  const sentence = queens === 0
    ? plural(locale, onTheWay, words.toFirst)
    : [plural(locale, queens, words.share.known), onTheWay > 0 && format(t.pawn.count.onTheWay, { count: formatNumber(locale, onTheWay) })].filter(Boolean).join(', ')

  const [board, smaller, piece, logo] = await Promise.all([
    pawnBoardImage(lead, { width: ROOM, height: 460 }, 64),
    second && pawnBoardImage(second, { width: 500, height: 240 }, 32),
    second ? null : pieceImage(queens > 0 ? 'queen' : 'pawn', lead.side, PIECE),
    fromPublic('brand', 'casa-philidor-papel.svg').then(dataUri),
  ])
  const leadName = courseName(lead.name)
  const caption = (notebook: Notebook) => countText(notebook.count, t.pawn.count, locale)

  return new ImageResponse(
    (
      <div style={{ width: WIDTH, height: HEIGHT, display: 'flex', position: 'relative', fontFamily: 'Garamond', color: C.ink }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dataUri(SHEET)} width={WIDTH} height={HEIGHT} alt="" style={{ position: 'absolute', left: 0, top: 0 }} />
        <div style={{ position: 'absolute', left: LEFT, top: LINE, width: ROOM, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', height: 2 * LINE, paddingTop: title.length > 21 ? 20 : 11, fontSize: title.length > 28 ? 56 : title.length > 21 ? 70 : 92, lineHeight: `${2 * LINE}px`, fontWeight: 500, letterSpacing: -1.5, whiteSpace: 'nowrap' }}>
            {title}
          </div>
          <div style={{ display: 'flex', height: LINE, fontSize: 42, lineHeight: `${LINE}px`, color: C.ink2 }}>{sentence}</div>
          <div style={{ display: 'flex', alignItems: 'center', height: lines(board.height + 40) }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={board.src} width={board.width} height={board.height} alt="" />
          </div>
          <div style={{ display: 'flex', height: LINE, lineHeight: `${LINE}px`, fontSize: leadName.length + caption(lead).length > 50 ? 30 : 38, whiteSpace: 'nowrap' }}>
            <span style={{ fontWeight: 600 }}>{leadName}</span>
            <span style={{ marginLeft: 18, color: C.ink2 }}>{caption(lead)}</span>
          </div>
          {second && smaller && (
            <div style={{ display: 'flex', alignItems: 'center', height: lines(smaller.height + 40), marginTop: LINE }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={smaller.src} width={smaller.width} height={smaller.height} alt="" />
              <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 32, width: ROOM - smaller.width - 32, fontSize: 34, lineHeight: 1.3 }}>
                <span style={{ fontWeight: 600 }}>{courseName(second.name)}</span>
                <span style={{ fontSize: 32, color: C.ink2 }}>{caption(second)}</span>
              </div>
            </div>
          )}
        </div>

        {piece ? (
          <div style={{ position: 'absolute', left: LEFT, right: RIGHT, top: 16 * LINE, height: 5 * LINE, display: 'flex', alignItems: 'flex-end', color: C.pen, fontStyle: 'italic' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={piece} width={PIECE} height={PIECE} alt="" style={{ marginLeft: -40 }} />
            <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 24, width: 500 }}>
              <span style={{ fontSize: 68, lineHeight: `${1.5 * LINE}px` }}>{words.share.quote}</span>
              <span style={{ fontSize: 38, lineHeight: `${LINE}px` }}>{SOURCE}</span>
            </div>
          </div>
        ) : (
          <div style={{ position: 'absolute', left: LEFT, right: RIGHT, top: 21 * LINE, height: LINE, display: 'flex', lineHeight: `${LINE}px`, fontSize: 40, fontStyle: 'italic', color: C.pen }}>
            <span>{words.share.quote}</span>
            <span style={{ marginLeft: 16 }}>{SOURCE}</span>
          </div>
        )}
        <div style={{ position: 'absolute', left: LEFT, right: RIGHT, top: 23 * LINE, height: LINE, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={38 * LOGO_RATIO} height={38} alt="Casa Philidor" />
          <span style={{ fontSize: 30, color: C.ink2 }}>{printedLink(request, localizedPath('/', locale))}</span>
        </div>
      </div>
    ),
    { width: WIDTH, height: HEIGHT, fonts: await ogFonts(), headers: { 'Cache-Control': 'private, no-store' } },
  )
}
