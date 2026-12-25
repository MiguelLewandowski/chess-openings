import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-metadata'

export const dynamic = 'force-dynamic'

// The student's screens, which only answer with the sign-in page, and the pages of a purchase
// (/comprar and /compra). Lessons and codes stay out of
// this list: a robot barred from them could not draw their link's preview.
const STUDENT_SCREENS = ['/admin', '/ajustes', '/compra', '/painel', '/play', '/profile', '/treino', '/trilha']

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl()
  return {
    rules: { userAgent: '*', disallow: STUDENT_SCREENS.flatMap((path) => [path, `/*${path}`]) },
    ...(base && { sitemap: new URL('/sitemap.xml', base).toString() }),
  }
}
