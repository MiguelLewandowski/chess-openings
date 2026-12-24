'use client'

import { useEffect } from 'react'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'

// Counts that a diagnosis got to the screen (once a day per visitor), never whose.
export function DiagnosisBeacon() {
  useEffect(() => {
    void recordVisitorEvent('diagnosis_ready')
  }, [])
  return null
}
