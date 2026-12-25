'use client'

import { useEffect } from 'react'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'
import { landingSource } from '@/lib/visit-source'

// Counts who saw the page of a course (once a day per visitor and course), never who it was.
export function CourseViewBeacon({ course }: { course: string }) {
  useEffect(() => {
    void recordVisitorEvent('course_view', { course, source: landingSource() })
  }, [course])
  return null
}
