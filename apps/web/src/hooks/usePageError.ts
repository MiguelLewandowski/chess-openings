'use client'

import { useEffect } from 'react'
import { reloadForMissingFile, tellServer } from '@/lib/browser-errors'

// A page that failed to draw. A file gone after a deploy reloads the page, once; anything else, or
// the same thing again after the reload, goes to the owner's list.
export function usePageError(error: Error & { digest?: string }): void {
  useEffect(() => {
    console.error('Page error:', error)
    if (!reloadForMissingFile(error)) tellServer(error)
  }, [error])
}
