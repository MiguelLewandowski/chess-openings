'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const LOOK_AGAIN_MS = 5000

/** Asks for the page again while the bank has not answered. */
export function KeepLooking() {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, LOOK_AGAIN_MS)
    return () => clearInterval(timer)
  }, [router])
  return null
}
