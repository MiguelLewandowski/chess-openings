import type { Metadata } from 'next'
import { LOCALES, LOCALE_TAG, OG_LOCALE, type Locale } from '@/i18n/locales'
import { localizedPath } from '@/i18n/negotiate'

// The name the student sees (brand decided on 13/12/2026; the same in every language).
// Packages and code identifiers keep the old "chess-openings" name on purpose.
export const BRAND_NAME = 'Casa Philidor'

// The preview of every page without one of its own: the landing's (app/imagem).
const OG_IMAGE = '/imagem'

// Link previews need an absolute image URL. SITE_URL wins; on Railway the public domain is
// injected by the platform; locally Next falls back to localhost.
export function siteUrl(): URL | undefined {
  const explicit = process.env.SITE_URL
  if (explicit) return new URL(explicit)
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN
  return railway ? new URL(`https://${railway}`) : undefined
}

// The same page in each language, so search engines (and a link sent to an English-speaking
// creator) land on the right one. Portuguese, the default, has no prefix.
function alternates(pathname: string, locale: Locale): Metadata['alternates'] {
  const languages: Record<string, string> = {}
  for (const each of LOCALES) languages[LOCALE_TAG[each]] = localizedPath(pathname, each)
  languages['x-default'] = localizedPath(pathname, 'pt')
  return { canonical: localizedPath(pathname, locale), languages }
}

export function siteMetadata({
  locale,
  pathname,
  meta,
}: {
  locale: Locale
  pathname: string
  meta: { title: string; description: string }
}): Metadata {
  const title = `${BRAND_NAME} · ${meta.title}`
  const image = localizedPath(OG_IMAGE, locale)
  return {
    metadataBase: siteUrl(),
    applicationName: BRAND_NAME,
    // Pages that set their own title show "<page> · Casa Philidor" in the tab.
    title: { default: title, template: `%s · ${BRAND_NAME}` },
    description: meta.description,
    alternates: alternates(pathname, locale),
    openGraph: {
      siteName: BRAND_NAME,
      title,
      description: meta.description,
      locale: OG_LOCALE[locale],
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt: BRAND_NAME }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: meta.description,
      images: [image],
    },
  }
}

/** A public page with a preview of its own (WhatsApp, X): title, text and a 1200x630 picture in the language of the link. */
export function previewMetadata({ title, description, image, locale }: { title: string; description: string; image: string; locale: Locale }): Metadata {
  const url = localizedPath(image, locale)
  return {
    title,
    description,
    openGraph: { siteName: BRAND_NAME, title, description, locale: OG_LOCALE[locale], type: 'website', images: [{ url, width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [url] },
  }
}
