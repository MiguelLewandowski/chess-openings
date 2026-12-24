import type { MetadataRoute } from 'next'
import { apiClient } from '@/lib/api-client'
import { siteAddresses } from '@/lib/site-map'
import { siteUrl } from '@/lib/site-metadata'

// The catalog and the site's address only exist at runtime.
export const dynamic = 'force-dynamic'

// Without the catalog this fails instead of answering a map with no books, which a search engine
// would take for books taken down.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl() ?? 'http://localhost:3000'
  const absolute = (path: string) => new URL(path, base).toString()
  return siteAddresses(await apiClient.openings.findAll()).map(({ path, languages }) => ({
    url: absolute(path),
    ...(languages && { alternates: { languages: Object.fromEntries(Object.entries(languages).map(([tag, each]) => [tag, absolute(each)])) } }),
  }))
}
