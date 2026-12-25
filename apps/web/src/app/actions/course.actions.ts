'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { COURSE_STATUSES, missingOfferField, type CourseOfferInput, type CourseStatus } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { createSession, getSession } from '@/lib/session'
import { sessionOf } from '@/lib/session-of'
import { reportError } from '@/lib/report-error'
import { getI18n } from '@/i18n/server'

type Result = { ok: boolean; text: string }

// Server actions are public endpoints: the role is checked here too, not only by the page.
async function asAdmin(done: 'saved' | 'renewed', change: (token: string) => Promise<unknown>): Promise<Result> {
  const [session, { t }] = await Promise.all([getSession(), getI18n()])
  const text = t.courses.admin
  if (session?.role !== 'ADMIN') return { ok: false, text: text.failed }
  try {
    await change(session.apiToken)
    revalidatePath('/', 'layout')
    return { ok: true, text: text[done] }
  } catch (error) {
    reportError('admin: changeCourse', error)
    return { ok: false, text: text.failed }
  }
}

export async function setCourseStatus(course: string, status: CourseStatus): Promise<Result> {
  return asAdmin('saved', async (token) => {
    if (!COURSE_STATUSES.includes(status)) throw new Error('Unknown course status.')
    await apiClient.admin.setCourseStatus(course, status, token)
  })
}

export async function renewPreviewLink(course: string): Promise<Result> {
  return asAdmin('renewed', (token) => apiClient.admin.renewPreviewLink(course, token))
}

export async function saveCourseOffer(course: string, offer: CourseOfferInput): Promise<Result> {
  const { t } = await getI18n()
  const missing = missingOfferField(offer)
  if (missing) return { ok: false, text: t.courses.offer.missing[missing] }
  const result = await asAdmin('saved', (token) => apiClient.admin.saveOffer(course, offer, token))
  return result.ok ? result : { ok: false, text: t.courses.offer.failed }
}

export async function saveAssistantSettings(course: string, settings: { enabled: boolean; ceilingCents: number }): Promise<Result> {
  return asAdmin('saved', (token) => apiClient.admin.saveAssistant(course, settings, token))
}

export async function saveLessonVideos(videos: readonly { id: string; videoUrl: string }[]): Promise<Result> {
  return asAdmin('saved', async (token) => {
    for (const { id, videoUrl } of videos) await apiClient.admin.setLessonVideo(id, videoUrl, token)
  })
}

// The course as a file its author can keep; null when it could not be read.
export async function exportCourse(slug: string): Promise<string | null> {
  const session = await getSession()
  if (session?.role !== 'ADMIN') return null
  try {
    return (await apiClient.admin.coursePgn(slug, session.apiToken)).pgn
  } catch (error) {
    reportError('admin: exportCourse', error)
    return null
  }
}

// The button of the secret link: whoever has no session enters as a guest, so the teacher plays
// the course without an account.
// `lesson`: the line of the index that was pressed; empty for the course's page.
export async function openPreviewAction(key: string, _previous: string | null, form: FormData): Promise<string> {
  const { t } = await getI18n()
  let course: string
  try {
    let token = (await getSession())?.apiToken
    if (!token) {
      const guest = await apiClient.auth.guest()
      await createSession(sessionOf(guest))
      token = guest.token
    }
    course = (await apiClient.previews.open(key, token)).course
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 429')) return t.auth.errors.tooManyGuests
    reportError('openPreview', error)
    return t.courses.preview.failed
  }
  const lesson = form.get('lesson')
  redirect(typeof lesson === 'string' && /^[\w-]+$/.test(lesson) ? `/lessons/${lesson}` : `/openings/${course}`)
}

// Whether it left. The text stays with whoever wrote it when it did not.
export async function sendPreviewNote({ lessonId, move, fen, text }: { lessonId: string; move: string | null; fen: string | null; text: string }): Promise<boolean> {
  const session = await getSession()
  if (!session) return false
  try {
    await apiClient.previews.note({ lessonId, move: move ?? undefined, fen: fen ?? undefined, text }, session.apiToken)
    return true
  } catch (error) {
    reportError('sendPreviewNote', error)
    return false
  }
}
