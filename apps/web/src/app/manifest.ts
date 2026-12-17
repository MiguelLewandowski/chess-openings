import type { MetadataRoute } from 'next'
import { BRAND_NAME } from '@/lib/site-metadata'

// "Add to home screen" on Android: the ink seal on paper, at 72% of the side, so it also fits the
// safe circle of a maskable icon (docs/estudio/marca/logo-porta-livro.md).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND_NAME,
    short_name: BRAND_NAME,
    start_url: '/',
    display: 'standalone',
    background_color: '#F6F0E4',
    theme_color: '#0C7052',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
