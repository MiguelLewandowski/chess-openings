import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { LOCALES } from '@/i18n/locales'
import { messagesFor } from '@/i18n/messages'
import { ReminderQuestion } from '../ReminderQuestion'

const setPreference = vi.fn()
const session = vi.fn()
vi.mock('@/lib/session', () => ({ getSession: () => session() }))
vi.mock('@/lib/api-client', () => ({ apiClient: { reminders: { setPreference: (...args: unknown[]) => setPreference(...args) } } }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

describe('the question about the e-mail', () => {
  it.each(LOCALES)('asks once with two answers, neither chosen beforehand (%s)', (locale) => {
    const t = messagesFor(locale).reminders.question
    const html = renderToStaticMarkup(createElement(ReminderQuestion, { t }))
    expect(html).toContain(t.ask)
    expect(html.match(/<button/g)).toHaveLength(2)
    expect(html).not.toMatch(/checked|aria-pressed="true"/)
  })

  it.each([true, false])('keeps the answer %s without drawing the lesson again', async (enabled) => {
    const { answerReminderQuestionAction } = await import('@/app/actions/reminders.actions')
    const { revalidatePath } = await import('next/cache')
    session.mockResolvedValue({ apiToken: 'token' })
    expect(await answerReminderQuestionAction(enabled)).toBe(true)
    expect(setPreference).toHaveBeenLastCalledWith(enabled, 'token')
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('says it was not kept when the session is over', async () => {
    const { answerReminderQuestionAction } = await import('@/app/actions/reminders.actions')
    session.mockResolvedValue(null)
    expect(await answerReminderQuestionAction(true)).toBe(false)
  })
})
