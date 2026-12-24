import { ImageResponse } from 'next/og'
import { LOCKUP_WIDTH } from '@/components/ui/brand-paths'
import { annotatedBoardSvg } from '@/lib/annotated-board'
import { BOOK_IMAGE, bookLines } from '@/lib/arrival-text'
import { clothFor, type Cloth } from '@/lib/bookshelf'
import { COURSE_LANGUAGE_BADGE } from '@/lib/course-cover'
import { loadBook } from '@/lib/load-arrival'
import { dataUri, fromPublic, ogFonts, ogPieces } from '@/lib/og-assets'
import { getI18n } from '@/i18n/server'

// The picture of a course link's preview: the course's book, as the library shows it, on the
// shop's paper. Outside the (app) group because a preview robot has no session; it draws only
// what the public catalog shows.

// The cloths of globals.css (--color-cloth-*): next/og does not read the stylesheet.
const CLOTH: Record<Cloth, string> = {
  green: '#0C5C45',
  wine: '#6B2A2A',
  navy: '#22344F',
  plum: '#4A2F4F',
  slate: '#34463F',
  walnut: '#5E4129',
  ochre: '#6B4D15',
}
const C = { paper: '#f7f6f1', ink: '#16181d', ink2: '#4a4d55', coverInk: '#F8EFDC', gold: '#E8CD8C' }
const BOARD = 268
const LOGO_HEIGHT = 40

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const [{ t, locale }, book] = await Promise.all([getI18n(), params.then(({ slug }) => loadBook(slug))])
  if (!book) return new Response('Not found', { status: 404 })

  const { name, subtitle, side, lessons, details } = bookLines(book, locale, t.home.shelf)
  const board =
    book.cover &&
    dataUri(annotatedBoardSvg({ fen: book.cover.fen, size: BOARD, label: '', pieceHref: await ogPieces(), coords: false, orientation: book.cover.player }))
  const logo = dataUri(await fromPublic('brand', 'casa-philidor-papel.svg'))
  const badge = book.language === locale ? null : COURSE_LANGUAGE_BADGE[book.language]

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', background: C.paper, color: C.ink, fontFamily: 'Garamond', padding: '0 80px' }}>
        <div
          style={{
            width: 350,
            height: 500,
            flexShrink: 0,
            display: 'flex',
            position: 'relative',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '36px 34px 30px 48px',
            background: CLOTH[clothFor(book.slug, book.isTutorial)],
            color: C.coverInk,
            borderRadius: '4px 12px 12px 4px',
            boxShadow: '0 24px 40px rgba(40,22,8,0.35)',
          }}
        >
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 14, background: 'rgba(0,0,0,0.18)', display: 'flex' }} />
          <div style={{ position: 'absolute', left: 26, top: 14, right: 14, bottom: 14, border: '1px solid rgba(217,184,108,0.55)', display: 'flex' }} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {side && <span style={{ fontSize: 22, fontWeight: 600, color: C.gold, textTransform: 'uppercase' }}>{side}</span>}
            <span style={{ fontSize: name.length > 22 ? 28 : 36, fontWeight: 500, lineHeight: 1.05, marginTop: 6 }}>{name}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {board ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={board} width={BOARD} height={BOARD} alt="" />
            ) : (
              <div style={{ width: BOARD, height: BOARD, border: '2px solid rgba(232,205,140,0.4)', display: 'flex' }} />
            )}
            <span style={{ fontSize: 22, fontWeight: 500, color: C.gold, marginTop: 10, alignSelf: 'flex-end' }}>{lessons}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 72 }}>
          <span style={{ fontSize: name.length > 22 ? 66 : 84, fontWeight: 600, letterSpacing: -1.5, lineHeight: 1.02 }}>{name}</span>
          {subtitle && <span style={{ fontSize: 40, fontStyle: 'italic', color: C.ink2, marginTop: 12 }}>{subtitle}</span>}
          <span style={{ fontSize: 34, color: C.ink2, marginTop: 24 }}>{[details, badge].filter(Boolean).join(' · ')}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={(LOGO_HEIGHT * LOCKUP_WIDTH) / 256} height={LOGO_HEIGHT} alt="Casa Philidor" style={{ marginTop: 56 }} />
        </div>
      </div>
    ),
    { ...BOOK_IMAGE, fonts: await ogFonts(), headers: { 'Cache-Control': 'public, max-age=86400' } },
  )
}
