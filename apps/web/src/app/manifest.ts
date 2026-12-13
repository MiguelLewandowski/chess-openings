import type { MetadataRoute } from 'next'
import { BRAND_NAME } from '@/lib/site-metadata'

// "Add to home screen" on Android: the app icons from the brand kit (the CP on the dark square).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND_NAME,
    short_name: BRAND_NAME,
    start_url: '/',
    display: 'standalone',
    background_color: '#F6F0E4',
    theme_color: '#0C7052',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
