'use client'

import { useEffect } from 'react'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'
import { visitSource } from '@/lib/visit-source'

// Counts the visit from the browser (crawlers that do not run scripts never get here). Once per
// page load: the root layout stays mounted while the visitor moves around the app, and the API
// counts each visitor once a day anyway. Only the kind of place they came from leaves the browser.
export function VisitBeacon() {
  useEffect(() => {
    const { search, host } = window.location
    void recordVisitorEvent('visit', visitSource({ referrer: document.referrer, search, host }))
  }, [])
  return null
}
