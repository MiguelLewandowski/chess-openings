'use client'

import { useEffect } from 'react'
import { recordVisit } from '@/app/actions/metrics.actions'

// Counts the visit from the browser (crawlers that do not run scripts never get here). Once per
// page load: the root layout stays mounted while the visitor moves around the app, and the API
// counts each visitor once a day anyway.
export function VisitBeacon() {
  useEffect(() => {
    void recordVisit()
  }, [])
  return null
}
