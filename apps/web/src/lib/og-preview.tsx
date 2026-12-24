import { ImageResponse } from 'next/og'
import { LOCKUP_WIDTH } from '@/components/ui/brand-paths'
import { annotatedBoardSvg } from './annotated-board'
import { shortLink, titleSize } from './card-footer'
import { dataUri, fromPublic, ogFonts, ogPieces } from './og-assets'
import { siteUrl } from './site-metadata'

// The light palette of globals.css for the images drawn on the server (next/og does not read the
// stylesheet, and an image does not follow the viewer's theme).
export const OG_PALETTE = {
  paper: '#f3eada',
  sheet: '#fffcf4',
  ink: '#1f1a14',
  ink2: '#594d3f',
  ink3: '#6b5d4b',
  rule: '#cdbb98',
  green: '#1f5a43',
  loss: '#a3302a',
  band: '#dcccab',
} as const

const C = OG_PALETTE
const BOARD = 534

interface Diagram {
  fen: string
  orientation?: 'white' | 'black'
  played?: { from: string; to: string }
  course?: { from: string; to: string }
}

/** The address as a card prints it: host and path only. */
export function printedLink(request: Request, path: string): string {
  return shortLink((siteUrl() ?? new URL(request.url)).toString(), path)
}

/** The 1200x630 preview of a link: a printed diagram, a title and the address. */
export async function previewImage({ diagram, title, text, note, link, cacheControl = 'public, max-age=86400' }: { diagram: Diagram; title: string; text: string; note?: string; link: string; cacheControl?: string }) {
  const [pieceArt, logo] = await Promise.all([ogPieces(), fromPublic('brand', 'casa-philidor-papel.svg')])
  const board = dataUri(annotatedBoardSvg({ ...diagram, size: BOARD, label: '', pieceArt, coords: false, print: true }))
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', background: C.paper, color: C.ink, fontFamily: 'Garamond', padding: '0 56px 0 48px' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={board} width={BOARD} height={BOARD} alt="" />
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, height: BOARD, marginLeft: 48 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dataUri(logo)} width={(32 * LOCKUP_WIDTH) / 256} height={32} alt="Casa Philidor" />
          <div style={{ display: 'flex', marginTop: 56, fontSize: titleSize(title, 514, 230, [76, 68, 60, 52]), fontWeight: 500, lineHeight: 1.04, letterSpacing: -1, textWrap: 'balance' }}>{title}</div>
          <div style={{ display: 'flex', marginTop: 22, fontSize: 28, lineHeight: 1.3, color: C.ink2 }}>{text}</div>
          {note && <div style={{ display: 'flex', marginTop: 10, fontSize: 28, fontStyle: 'italic', color: C.ink2 }}>{note}</div>}
          <div style={{ display: 'flex', marginTop: 'auto', paddingTop: 16, borderTop: `1px solid ${C.rule}`, fontSize: 24, fontWeight: 600, color: C.green }}>{link}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await ogFonts(), headers: { 'Cache-Control': cacheControl } },
  )
}
