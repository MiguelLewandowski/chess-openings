import { LOCKUP_WIDTH } from '@/components/ui/brand-paths'
import { ImageResponse } from 'next/og'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { getI18n } from '@/i18n/server'
import { cleanCardName, parseCardStyle, styleCard } from '@/lib/style-card'
import { dataUri, fromPublic, ogFonts, ogPieces } from '@/lib/og-assets'

// The style card as an image for Instagram (1080x1350), in the light palette of the kit. It
// carries the archetype and, if the player typed one, a name: nothing else about anyone.
const C = {
  paper: '#f7f6f1',
  ink: '#16181d',
  ink2: '#4a4d55',
  ink3: '#85878d',
  rule: '#d8d4ca',
  green: '#0f8460',
}
const BOARD = 616
const LOGO_RATIO = LOCKUP_WIDTH / 256

type Params = Promise<{ estilo: string }>

export async function GET(request: Request, { params }: { params: Params }) {
  const style = parseCardStyle((await params).estilo)
  if (!style) return new Response('Estilo inválido', { status: 404 })
  const name = cleanCardName(new URL(request.url).searchParams.get('nome'))
  const { t, locale } = await getI18n()
  const text = t.quiz
  const card = styleCard(style, text, locale)

  const board = dataUri(
    annotatedBoardSvg({ fen: card.fen, size: BOARD, label: card.caption, course: card.arrow, pieceHref: await ogPieces(), coords: false, orientation: card.orientation }),
  )
  const logo = dataUri(await fromPublic('brand', 'casa-philidor-papel.svg'))
  const champion = card.champion
  const titleSize = card.title.length > 13 ? 104 : 120

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: C.paper, color: C.ink, fontFamily: 'Garamond' }}>
        <div style={{ position: 'absolute', left: 40, top: 40, width: 1000, height: 1214, border: `2px solid ${C.ink}`, display: 'flex' }} />
        <div style={{ position: 'absolute', left: 50, top: 50, width: 980, height: 1194, border: `1px solid ${C.ink}`, display: 'flex' }} />

        <div style={{ position: 'absolute', left: 106, right: 104, top: 96, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={36 * LOGO_RATIO} height={36} alt="Casa Philidor" />
          <span style={{ fontSize: 30, fontStyle: 'italic', color: C.ink2 }}>{text.card.label}</span>
        </div>

        <div style={{ position: 'absolute', left: 104, right: 104, top: 178, display: 'flex', fontSize: titleSize, fontWeight: 500, letterSpacing: -2, lineHeight: 1.1 }}>
          {card.title}
        </div>
        <div style={{ position: 'absolute', left: 104, right: 104, top: 338, display: 'flex', alignItems: 'baseline', fontSize: 44 }}>
          <span style={{ fontStyle: 'italic', color: C.ink2 }}>{text.card.playsLike}</span>
          <span style={{ fontWeight: 600, marginLeft: 12 }}>{champion}</span>
        </div>

        <div style={{ position: 'absolute', left: 104, top: 444, display: 'flex', padding: 6, border: `2px solid ${C.rule}`, background: '#ffffff' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={board} width={BOARD} height={BOARD} alt="" />
        </div>

        <div style={{ position: 'absolute', left: 768, right: 104, top: 444, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 46, fontWeight: 600, color: C.green }}>{card.move}</span>
          <span style={{ fontSize: 24, lineHeight: 1.35, fontStyle: 'italic', color: C.ink2, marginTop: 10, paddingBottom: 24, borderBottom: `2px solid ${C.rule}` }}>
            {card.detail}
          </span>
          {card.traits.map((trait) => (
            <div key={trait.key} style={{ display: 'flex', flexDirection: 'column', marginTop: 26 }}>
              <span style={{ fontSize: 32 }}>{trait.label}</span>
              <div style={{ display: 'flex', marginTop: 10 }}>
                {Array.from({ length: 5 }, (_, i) => (
                  <div
                    key={i}
                    style={{
                      width: 22,
                      height: 22,
                      marginLeft: 6,
                      marginRight: 6,
                      transform: 'rotate(45deg)',
                      border: `2px solid ${C.ink}`,
                      background: i < trait.value ? C.ink : 'transparent',
                      display: 'flex',
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            position: 'absolute',
            left: 104,
            right: 104,
            top: 1150,
            paddingTop: 26,
            borderTop: `2px solid ${C.rule}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
          }}
        >
          <span style={{ fontSize: 32, fontWeight: 600, color: C.green }}>{card.path}</span>
          {name && <span style={{ fontSize: 32, fontStyle: 'italic', color: C.ink2 }}>{name}</span>}
        </div>

        <div style={{ position: 'absolute', left: 40, right: 40, top: 1282, display: 'flex', justifyContent: 'center', fontSize: 27, fontStyle: 'italic', color: C.ink2 }}>
          {text.card.footer}
        </div>
      </div>
    ),
    { width: 1080, height: 1350, fonts: await ogFonts(), headers: { 'Cache-Control': 'public, max-age=86400' } },
  )
}
