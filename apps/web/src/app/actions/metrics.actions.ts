'use server'

import { headers } from 'next/headers'
import type { BuyPlace, VisitSource, VisitorEventType } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'

// They feed only the owner's numbers (/admin/numeros): they never fail the page and never
// count the owner. The API keeps neither the IP nor the browser, only the day's hash.

export async function recordVisitorEvent(type: VisitorEventType, details: { source?: VisitSource; course?: string; place?: BuyPlace } = {}): Promise<void> {
  const session = await getSession()
  if (session?.role === 'ADMIN') return
  try {
    const userAgent = (await headers()).get('user-agent')?.slice(0, 512) ?? undefined
    await apiClient.events.record({ type, userAgent, ...details })
  } catch (error) {
    console.error(`Event ${type} not counted:`, error)
  }
}

export async function recordLessonStart(lessonId: string): Promise<void> {
  const session = await getSession()
  if (!session || session.role === 'ADMIN') return
  try {
    await apiClient.events.record({ type: 'lesson_start', lessonId }, session.apiToken)
  } catch (error) {
    console.error('Lesson start not counted:', error)
  }
}

// The day's session came to its end ("done for today"), once a day per account on the API side.
export async function recordSessionDone(): Promise<void> {
  const session = await getSession()
  if (!session || session.role === 'ADMIN') return
  try {
    await apiClient.events.record({ type: 'session_done' }, session.apiToken)
  } catch (error) {
    console.error('Finished day not counted:', error)
  }
}
