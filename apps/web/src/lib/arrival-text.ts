import type { Metadata } from 'next'
import { coverSide } from '@/lib/bookshelf'
import { courseName } from '@/lib/course-name'
import { ownDescription } from '@/lib/opening-blurb'
import { BRAND_NAME } from '@/lib/site-metadata'
import type { ArrivalBook } from '@/lib/load-arrival'
import { format, plural } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import { OG_LOCALE, type Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export interface BookLines {
  name: string
  subtitle?: string
  // "De brancas", "Finais", "Tutorial"; null when unknown.
  side: string | null
  // "15 lições"
  lessons: string
  // "15 lições, de brancas"
  details: string
}

export function bookLines(book: ArrivalBook, locale: Locale, t: Messages['home']['shelf']): BookLines {
  const [name, subtitle] = courseName(book.name).split(/:\s*/, 2)
  const side = coverSide(book, book.cover, book.startFen, t)
  const lessons = plural(locale, book.lessonCount, t.lessons)
  const inline = side && side.charAt(0).toLowerCase() + side.slice(1)
  return { name, subtitle, side, lessons, details: [lessons, inline].filter(Boolean).join(', ') }
}

export const BOOK_IMAGE = { width: 1200, height: 630 }

// The preview of a course link (WhatsApp, YouTube, Google). A robot has no session, so it follows
// the redirect to the sign-in page and reads this there. `canonical` stays that page's own
// address: pointing back to the course would send the robot around in circles.
export function bookPreview({ book, next, locale, t }: { book: ArrivalBook; next: string; locale: Locale; t: Messages }): Metadata {
  const name = courseName(book.name)
  const title = `${name} · ${BRAND_NAME}`
  const description = ownDescription(book.description) ?? format(t.auth.arrival.previewText, { lessons: bookLines(book, locale, t.home.shelf).details })
  const image = localizedPath(`/openings/${book.slug}/capa`, locale)
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: localizedPath(`/login?next=${encodeURIComponent(next)}`, locale) },
    openGraph: {
      siteName: BRAND_NAME,
      title,
      description,
      locale: OG_LOCALE[locale],
      type: 'website',
      images: [{ url: image, ...BOOK_IMAGE, alt: name }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
