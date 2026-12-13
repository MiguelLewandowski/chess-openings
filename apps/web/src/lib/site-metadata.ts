import type { Metadata } from 'next'

// The name the student sees (brand decided on 13/12/2026; same in Portuguese and Spanish).
// Packages and code identifiers keep the old "chess-openings" name on purpose.
export const BRAND_NAME = 'Casa Philidor'

const TITLE = `${BRAND_NAME} · Aberturas de xadrez que ficam na memória`
// The link preview card from the brand kit (docs/estudio/marca/kit-casa-philidor/og-image.png).
const OG_IMAGE = '/og-image.png'

const DESCRIPTION =
  'Veja cada linha comentada, jogue de memória e revise no dia certo: a repetição espaçada (SM-2) agenda cada linha pelo seu desempenho.'

// Link previews need an absolute image URL. SITE_URL wins; on Railway the public domain is
// injected by the platform; locally Next falls back to localhost.
export function siteUrl(): URL | undefined {
  const explicit = process.env.SITE_URL
  if (explicit) return new URL(explicit)
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN
  return railway ? new URL(`https://${railway}`) : undefined
}

export const siteMetadata: Metadata = {
  metadataBase: siteUrl(),
  applicationName: BRAND_NAME,
  // Pages that set their own title show "<page> · Casa Philidor" in the tab.
  title: {
    default: TITLE,
    template: `%s · ${BRAND_NAME}`,
  },
  description: DESCRIPTION,
  openGraph: {
    siteName: BRAND_NAME,
    title: TITLE,
    description: DESCRIPTION,
    locale: 'pt_BR',
    type: 'website',
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: BRAND_NAME }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
}
