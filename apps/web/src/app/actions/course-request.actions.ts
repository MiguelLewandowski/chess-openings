'use server'

import { GAME_PLATFORMS, type GamePlatform, type PieceColor } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { reportError } from '@/lib/report-error'
import { getI18n } from '@/i18n/server'

// "I want this course" on a weakness without a course. The API counts it once a day per person.
export async function requestCourse(input: { family: string; color: PieceColor; platform: GamePlatform }): Promise<{ ok: boolean }> {
  if (!GAME_PLATFORMS.includes(input.platform) || (input.color !== 'white' && input.color !== 'black')) return { ok: false }
  const [session, { locale }] = await Promise.all([getSession(), getI18n()])
  try {
    await apiClient.courseRequests.create(
      { family: input.family, color: input.color, platform: input.platform, language: locale },
      session?.apiToken,
    )
    return { ok: true }
  } catch (error) {
    reportError('requestCourse', error)
    return { ok: false }
  }
}
