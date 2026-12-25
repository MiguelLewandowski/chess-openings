import { describe, expect, it } from 'vitest'
import { courseArrivedEmail, courseDeliveryEmail } from '../CourseSale'
import { LANGUAGES } from '../Language'
import { passwordResetEmail } from '../PasswordReset'
import { studyReminderEmail } from '../StudyReminder'

const LINK = 'https://casa.example/abrir?a=1&b=2'
const STOP = 'https://casa.example/parar?token=x'

const mails = LANGUAGES.flatMap((language) => [
  { kind: 'purchase', language, ...courseDeliveryEmail(language, { courseName: 'Curso <Um>', code: 'ABCD-2345', link: LINK }) },
  { kind: 'arrival', language, ...courseArrivedEmail(language, { courseName: 'Curso <Um>', code: null, link: LINK, toLesson: true }) },
  { kind: 'password', language, ...passwordResetEmail(language, { name: 'Ana <3', link: LINK }) },
  {
    kind: 'reminder',
    language,
    ...studyReminderEmail(language, { name: 'Ana <3', dueCount: 3, courseName: 'Curso <Um>', reviewsLink: LINK, unsubscribeLink: STOP, final: true }),
  },
])

// What a reader sees, without the tags.
const seen = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>|<title>.*?<\/title>/g, '')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

describe.each(mails)('the $kind e-mail in $language', ({ kind, language, subject, text, html }) => {
  it('has the house at the top and one button, the green one', () => {
    expect(html).toContain(`<html lang="${language}">`)
    expect(seen(html).trim().startsWith('Casa Philidor')).toBe(true)
    expect(html.match(/<a class="act"/g)).toHaveLength(1)
    expect(html).toContain('href="https://casa.example/abrir?a=1&amp;b=2"')
    expect(html).toMatch(/<a class="act"[^>]*font-size:18px/)
  })

  it('says the same thing in plain text', () => {
    expect(subject).not.toMatch(/\n/)
    expect(text).toContain(LINK)
    expect(text).not.toMatch(/<\/|&amp;|undefined/)
    const flat = text.replace(/\s+/g, ' ')
    for (const line of seen(html).split('\n').map((l) => l.trim()).filter(Boolean)) expect(flat).toContain(line)
  })

  it('keeps names and courses from writing markup', () => {
    expect(html).not.toMatch(/<Um>|Ana <3/)
    expect(html).toContain(kind === 'password' ? 'Ana &lt;3' : 'Curso &lt;Um&gt;')
  })

  // Phones that drop the <style> block only lose the dark colors.
  it('reads whole without the style block', () => {
    const bare = html.replace(/<style>[\s\S]*?<\/style>/, '')
    expect(bare).not.toMatch(/<(p|td|a) class="(ink|soft|act)"(?![^>]*color:)/)
    expect(bare).not.toMatch(/font-size:1[0-5]px/)
  })
})

it('stops the reminders from the e-mail itself, and only them', () => {
  for (const { kind, html, text } of mails) {
    expect(html.includes(STOP)).toBe(kind === 'reminder')
    expect(text.includes(STOP)).toBe(kind === 'reminder')
  }
})
