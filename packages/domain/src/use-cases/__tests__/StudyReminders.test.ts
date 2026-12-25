import { describe, it, expect } from 'vitest'
import { SendStudyReminders } from '../SendStudyReminders'
import { ChangeStudyReminders, InvalidUnsubscribeTokenError } from '../ChangeStudyReminders'
import { absenceDay, brasiliaDay, studyReminderEmail } from '../../entities/StudyReminder'
import type { IStudyReminderRepository, ReminderCandidate } from '../../repositories/IStudyReminderRepository'
import type { IMailer, MailMessage } from '../../services/IMailer'
import type { IUnsubscribeTokens } from '../../services/IUnsubscribeTokens'

// 19:00 in Brasília (UTC-3) on 15/12/2026.
const NOW = new Date('2026-12-15T22:00:00Z')
const daysAgo = (days: number, hourUtc = 15) =>
  new Date(Date.UTC(2026, 11, 15 - days, hourUtc))

function candidate(overrides: Partial<ReminderCandidate> = {}): ReminderCandidate {
  return {
    userId: 'ana',
    email: 'ana@example.com',
    name: 'Ana',
    lastStudyDate: daysAgo(1),
    dueCount: 3,
    oldestDue: daysAgo(0, 12),
    courseName: 'Abertura Italiana',
    language: 'pt',
    ...overrides,
  }
}

function fakes(candidates: ReminderCandidate[], { failFor = '' } = {}) {
  const claimed = new Set<string>()
  const enabled: Record<string, boolean> = { ana: true, bia: true }
  const outbox: MailMessage[] = []
  const repo: IStudyReminderRepository = {
    findCandidates: async () => candidates.filter((c) => enabled[c.userId] !== false),
    claim: async (userId, day) => {
      const key = `${userId}:${day}`
      if (claimed.has(key)) return false
      claimed.add(key)
      return true
    },
    release: async (userId, day) => void claimed.delete(`${userId}:${day}`),
    setEnabled: async (userId, value) => {
      if (!(userId in enabled)) return false
      enabled[userId] = value
      return true
    },
  }
  const mailer: IMailer = {
    send: async (mail) => {
      if (mail.to === failFor) throw new Error('SMTP down')
      outbox.push(mail)
    },
  }
  const tokens: IUnsubscribeTokens = {
    sign: (userId) => `signed-${userId}`,
    verify: (token) => (token.startsWith('signed-') ? token.slice('signed-'.length) : null),
  }
  const send = new SendStudyReminders(repo, mailer, tokens, () => NOW)
  const change = new ChangeStudyReminders(repo, tokens)
  return { send, change, outbox, claimed, enabled }
}

const run = (send: SendStudyReminders) => send.execute({ appUrl: 'https://casaphilidor.com/' })

describe('brasiliaDay / absenceDay', () => {
  it('uses the Brasília calendar, not UTC', () => {
    // 01:00 UTC on the 16th is still 22:00 of the 15th in Brasília.
    expect(brasiliaDay(new Date('2026-12-16T01:00:00Z'))).toBe('2026-12-15')
  })

  it('counts the first day the reviews waited after the last study as day 1', () => {
    expect(absenceDay({ now: NOW, lastStudyDate: daysAgo(1), oldestDue: daysAgo(3) })).toBe(1)
    expect(absenceDay({ now: NOW, lastStudyDate: daysAgo(4), oldestDue: daysAgo(10) })).toBe(4)
  })

  it('starts counting when the review fell due, if that came after the last study', () => {
    // Studied 30 days ago, the review came due yesterday: day 2, not day 30.
    expect(absenceDay({ now: NOW, lastStudyDate: daysAgo(30), oldestDue: daysAgo(1) })).toBe(2)
  })

  it('is null when the student already studied today', () => {
    expect(absenceDay({ now: NOW, lastStudyDate: daysAgo(0, 13), oldestDue: daysAgo(2) })).toBeNull()
  })
})

describe('SendStudyReminders', () => {
  it("speaks of the student's own repertoire when no course has anything due", async () => {
    const { send, outbox } = fakes([candidate({ courseName: null, language: 'en', dueCount: 2 })])
    await run(send)
    expect(outbox[0].text).toContain('You have 2 moves of your repertoire for today.')
  })

  it('mails a student with due reviews who did not study today, with count, course, link and unsubscribe', async () => {
    const { send, outbox } = fakes([candidate()])
    const result = await run(send)

    expect(result.sent).toBe(1)
    expect(outbox).toHaveLength(1)
    const [mail] = outbox
    expect(mail.to).toBe('ana@example.com')
    expect(mail.subject).toContain('3')
    expect(mail.text).toContain('Abertura Italiana')
    expect(mail.text).toContain('https://casaphilidor.com/painel')
    expect(mail.text).toContain('https://casaphilidor.com/lembretes/descadastrar?token=signed-ana')
    expect(mail.html).toContain('href="https://casaphilidor.com/painel"')
    expect(mail.headers?.['List-Unsubscribe']).toBe('<https://casaphilidor.com/lembretes/descadastrar/one-click?token=signed-ana>')
    expect(mail.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
  })

  it('never mails a guest account', async () => {
    const { send, outbox } = fakes([candidate({ email: 'visitante-9@visitante.invalid' })])
    await run(send)
    expect(outbox).toHaveLength(0)
  })

  it('does not mail a student who already studied today', async () => {
    const { send, outbox } = fakes([candidate({ lastStudyDate: daysAgo(0, 12) })])
    await run(send)
    expect(outbox).toHaveLength(0)
  })

  it('does not mail a student who turned the reminders off', async () => {
    const { send, outbox, enabled } = fakes([candidate()])
    enabled.ana = false
    await run(send)
    expect(outbox).toHaveLength(0)
  })

  it('mails only on days 1, 2, 4 and 7 away, then stops on its own', async () => {
    const sentOn: number[] = []
    for (let away = 1; away <= 12; away++) {
      const { send, outbox } = fakes([candidate({ lastStudyDate: daysAgo(away), oldestDue: daysAgo(away + 5) })])
      await run(send)
      if (outbox.length) sentOn.push(away)
    }
    expect(sentOn).toEqual([1, 2, 4, 7])
  })

  it('says on day 7 that the reminders are pausing', async () => {
    const { send, outbox } = fakes([candidate({ lastStudyDate: daysAgo(7), oldestDue: daysAgo(9) })])
    await run(send)
    expect(outbox[0].text).toMatch(/pausar/i)
  })

  it('sends once a day even if it runs twice (or on two instances)', async () => {
    const { send, outbox } = fakes([candidate()])
    await run(send)
    const second = await run(send)
    expect(outbox).toHaveLength(1)
    expect(second.sent).toBe(0)
  })

  it('frees the day when the e-mail fails, and goes on with the others', async () => {
    const { send, outbox, claimed } = fakes([
      candidate(),
      candidate({ userId: 'bia', email: 'bia@example.com', name: null }),
    ], { failFor: 'ana@example.com' })
    const result = await run(send)

    expect(result).toEqual({ sent: 1, failed: 1 })
    expect(outbox.map((m) => m.to)).toEqual(['bia@example.com'])
    expect(claimed.has('ana:2026-12-15')).toBe(false)
  })

  it('writes the e-mail in the language of the course', async () => {
    const { send, outbox } = fakes([candidate({ language: 'en', courseName: 'Italian Game' })])
    await run(send)
    expect(outbox[0].subject).toMatch(/card/i)
  })
})

describe('studyReminderEmail', () => {
  it('escapes the name and the course in the HTML', () => {
    const mail = studyReminderEmail('pt', {
      name: '<b>Ana</b>',
      dueCount: 1,
      courseName: 'A & B',
      reviewsLink: 'https://x/painel',
      unsubscribeLink: 'https://x/u',
      final: false,
    })
    expect(mail.html).toContain('&lt;b&gt;Ana&lt;/b&gt;')
    expect(mail.html).toContain('A &amp; B')
    expect(mail.subject).toContain('1 cartão')
  })
})

describe('ChangeStudyReminders', () => {
  it('turns the reminders off with a valid signed token, no login', async () => {
    const { change, enabled } = fakes([])
    await change.unsubscribeByToken('signed-ana')
    expect(enabled.ana).toBe(false)
  })

  it('offers no way to turn them back on with the token: only the logged-in profile can', () => {
    const { change } = fakes([])
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(change)).sort()).toEqual(['constructor', 'forUser', 'unsubscribeByToken'])
  })

  it('refuses a forged token or one for an account that no longer exists', async () => {
    const { change } = fakes([])
    await expect(change.unsubscribeByToken('forged')).rejects.toBeInstanceOf(InvalidUnsubscribeTokenError)
    await expect(change.unsubscribeByToken('signed-ghost')).rejects.toBeInstanceOf(InvalidUnsubscribeTokenError)
  })

  it('lets the logged-in student switch them off and back on from the profile', async () => {
    const { change, enabled } = fakes([])
    await change.forUser('bia', false)
    expect(enabled.bia).toBe(false)
    await change.forUser('bia', true)
    expect(enabled.bia).toBe(true)
  })
})
