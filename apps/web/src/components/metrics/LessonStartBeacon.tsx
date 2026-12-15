'use client'

import { useEffect } from 'react'
import { recordLessonStart } from '@/app/actions/metrics.actions'

// Counts that the student opened this lesson (once a day per lesson, on the API side).
export function LessonStartBeacon({ lessonId }: { lessonId: string }) {
  useEffect(() => {
    void recordLessonStart(lessonId)
  }, [lessonId])
  return null
}
