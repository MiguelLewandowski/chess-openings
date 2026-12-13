import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { OpeningDiagnosis } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { PLATFORM_LABEL, openingWith, parseDiagnosisParams, percent } from '@/lib/diagnosis'
import { cardRows, chooseHighlight, diagnosisPath, formatPoints, marginPoints, pointsText } from '@/lib/diagnosis-visual'
import { getI18n } from '@/i18n/server'
import { format, plural } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { BRAND_NAME, siteUrl } from '@/lib/site-metadata'

// The share card, drawn on the server: portrait for Instagram (1080x1350), landscape for link
// previews (1200x630). Always the light palette: an image does not follow the viewer's theme.
const FORMATS = {
  retrato: { width: 1080, height: 1350, pad: 80, headline: 66, rows: 5 },
  link: { width: 1200, height: 630, pad: 56, headline: 50, rows: 3 },
} as const

const C = {
  paper: '#F6F0E4',
  card: '#FFFCF6',
  ink: '#1A1814',
  inkSoft: '#524C43',
  inkFaint: '#6B6458',
  line: '#B9AF9F',
  green: '#0C7052',
  below: '#BC3429',
  above: '#0F8460',
  chance: '#B9AF9F',
}

// The static OFL fonts in public/fonts/og (the app's own are variable woff2, which the image
// renderer does not read). Next's standalone server runs from apps/web, so the path holds there too.
async function fonts() {
  const dir = join(process.cwd(), 'public', 'fonts', 'og')
  const [garamond, sans, sansBold] = await Promise.all([
    readFile(join(dir, 'eb-garamond-latin-600-normal.woff')),
    readFile(join(dir, 'public-sans-latin-400-normal.woff')),
    readFile(join(dir, 'public-sans-latin-600-normal.woff')),
  ])
  return [
    { name: 'Garamond', data: garamond, weight: 600 as const, style: 'normal' as const },
    { name: 'Sans', data: sans, weight: 400 as const, style: 'normal' as const },
    { name: 'Sans', data: sansBold, weight: 600 as const, style: 'normal' as const },
  ]
}

function host(request: Request): string {
  const base = siteUrl() ?? new URL(request.url)
  return base.host
}

type Params = Promise<{ plataforma: string; usuario: string }>

export async function GET(request: Request, { params }: { params: Params }) {
  const { plataforma, usuario } = await params
  const query = parseDiagnosisParams({ plataforma, usuario: decodeURIComponent(usuario) })
  if (!query) return new Response('Diagnóstico inválido', { status: 404 })

  const layout = new URL(request.url).searchParams.get('formato') === 'retrato' ? FORMATS.retrato : FORMATS.link
  // Only the diagnosis already computed: a card (or a preview robot) never spends a diagnosis.
  // Without one in memory the card comes out generic.
  const cached = await apiClient.diagnosis.cached(query.platform, query.username)
  const diagnosis = cached && cached.gamesAnalyzed > 0 ? cached : null
  // The card speaks the language of its link (the proxy sets it from /en/..., /es/...).
  const { t, locale } = await getI18n()
  const link = `${host(request)}${localizedPath(diagnosisPath(query.platform, query.username), locale)}`

  return new ImageResponse(
    <Card
      diagnosis={diagnosis}
      username={query.username}
      platform={PLATFORM_LABEL[query.platform]}
      link={link}
      layout={layout}
      t={t.diagnosis}
      locale={locale}
    />,
    {
      width: layout.width,
      height: layout.height,
      fonts: await fonts(),
      headers: { 'Cache-Control': diagnosis ? 'public, max-age=600' : 'no-store' },
    },
  )
}

function Card({
  diagnosis,
  username,
  platform,
  link,
  layout,
  t,
  locale,
}: {
  diagnosis: OpeningDiagnosis | null
  username: string
  platform: string
  link: string
  layout: (typeof FORMATS)[keyof typeof FORMATS]
  t: Messages['diagnosis']
  locale: Locale
}) {
  const text = t.visual
  const highlight = diagnosis ? chooseHighlight(diagnosis, t, locale) : null
  const rows = diagnosis ? cardRows(diagnosis.openings, layout.rows, t, locale, highlight?.stat ?? undefined) : []
  const scaleMax = Math.max(2, ...rows.flatMap((r) => [Math.abs(r.low), Math.abs(r.high)]))
  const at = (points: number) => 50 + (Math.max(-scaleMax, Math.min(scaleMax, points)) / scaleMax) * 50
  const strength = diagnosis && highlight?.kind === 'weakness' ? diagnosis.strengths[0] : undefined
  const stat = highlight?.stat ?? null
  const portrait = layout.rows > 3
  const small = portrait ? 26 : 20

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: C.paper,
        padding: layout.pad,
        fontFamily: 'Sans',
        color: C.ink,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: small, color: C.inkSoft }}>
        <span style={{ fontWeight: 600, color: C.green }}>{t.meta.title}</span>
        <span>
          {username} · {platform}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          marginTop: portrait ? 56 : 28,
          fontFamily: 'Garamond',
          fontWeight: 600,
          fontSize: layout.headline,
          lineHeight: 1.15,
        }}
      >
        {highlight ? highlight.sentence : format(text.cardFallback, { username })}
      </div>

      {stat && (
        <div style={{ display: 'flex', marginTop: portrait ? 28 : 16, fontSize: small, color: C.inkSoft, lineHeight: 1.4 }}>
          {format(text.cardDetail, {
            games: plural(locale, stat.games, t.sentences.games),
            score: percent(locale, stat.score),
            expected: percent(locale, stat.expectedScore),
            margin: pointsText(marginPoints(stat), t, locale),
          })}
        </div>
      )}

      {rows.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: portrait ? 64 : 28, gap: portrait ? 26 : 14 }}>
          {rows.map((row) => (
            <div key={row.key} style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: small, color: C.ink }}>
                <span>{row.label}</span>
                <span style={{ fontFamily: 'Garamond', fontWeight: 600, fontSize: small + 6 }}>
                  {formatPoints(row.diff, locale, { signed: true })}
                </span>
              </div>
              <div style={{ display: 'flex', position: 'relative', height: portrait ? 22 : 16, marginTop: 6 }}>
                <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: C.line }} />
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${at(row.low)}%`,
                    width: `${at(row.high) - at(row.low)}%`,
                    background: row.tone === 'below' ? '#BC342926' : row.tone === 'above' ? '#0F846026' : '#B9AF9F4D',
                    borderRadius: 4,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: '25%',
                    bottom: '25%',
                    left: `${Math.min(50, at(row.diff))}%`,
                    width: `${Math.max(0.6, Math.abs(at(row.diff) - 50))}%`,
                    background: C[row.tone],
                    borderRadius: 4,
                  }}
                />
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: small - 6, color: C.inkFaint }}>
            <span>{text.cardBelow}</span>
            <span>{text.cardBand}</span>
            <span>{text.cardAbove}</span>
          </div>
        </div>
      )}

      {strength && portrait && (
        <div style={{ display: 'flex', marginTop: 48, fontSize: small + 2, color: C.ink }}>
          {format(text.cardStrength, {
            opening: openingWith(strength.family, strength.color, t.sentences, locale),
            points: pointsText(strength.pointsDiff, t, locale, { signed: true }),
          })}
        </div>
      )}

      <div style={{ display: 'flex', marginTop: 'auto', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <span style={{ fontSize: small - 2, color: C.inkFaint }}>
          {diagnosis ? plural(locale, diagnosis.gamesAnalyzed, { one: text.cardGames, other: text.cardGames }) : text.publicDataOnly}
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <span style={{ fontFamily: 'Garamond', fontWeight: 600, fontSize: small + 4, color: C.green }}>{BRAND_NAME}</span>
          <span style={{ fontSize: small - 4, color: C.inkFaint }}>{link}</span>
        </div>
      </div>
    </div>
  )
}
