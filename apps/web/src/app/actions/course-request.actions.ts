'use server'

import { GAME_PLATFORMS, isGuestEmail, type GamePlatform, type PieceColor } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'

// notify: the request is on an account with an e-mail, so we can say when the course is out.
export type CourseRequestOutcome = { ok: true; notify: boolean } | { ok: false }

// "I want this course" on a weakness without a course. The API counts it once a day per person.
export async function requestCourse(input: { family: string; color: PieceColor; platform: GamePlatform }): Promise<CourseRequestOutcome> {
  if (!GAME_PLATFORMS.includes(input.platform) || (input.color !== 'white' && input.color !== 'black')) return { ok: false }
  const [session, { locale }] = await Promise.all([getSession(), getI18n()])
  try {
    await apiClient.courseRequests.create(
      { family: input.family, color: input.color, platform: input.platform, language: locale },
      session?.apiToken,
    )
    return { ok: true, notify: !!session && !isGuestEmail(session.email) }
  } catch (error) {
    console.error('Failed to record the course request:', error)
    return { ok: false }
  }
}
