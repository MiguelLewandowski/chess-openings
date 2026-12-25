import { describe, expect, it } from 'vitest'
import { ForgetOldData } from '../ForgetOldData'

describe('ForgetOldData', () => {
  it('asks for each kind of old data with its own deadline, the guests last', async () => {
    const calls: [string, string][] = []
    const step = (name: string, deleted: number) => async (limit: Date | string) => {
      calls.push([name, typeof limit === 'string' ? limit : limit.toISOString()])
      return deleted
    }
    // 1:30 UTC is still the day before in Brasília.
    const now = () => new Date('2026-12-24T01:30:00Z')

    const result = await new ForgetOldData(
      {
        deleteVisitorSaltsBefore: step('salts', 1),
        deletePasswordLinksBefore: step('links', 2),
        deleteReminderRecordsBefore: step('reminders', 3),
        forgetUnlinkedBuyersBefore: step('buyers', 5),
        deleteAssistantQuestionsBefore: step('questions', 6),
        forgetAppErrorsBefore: step('errors', 7),
        deleteGuestsUnseenSince: step('guests', 4),
      },
      now,
    ).execute()

    expect(calls).toEqual([
      ['salts', '2026-12-23'],
      ['links', '2026-12-17T01:30:00.000Z'],
      ['reminders', '2026-09-25T01:30:00.000Z'],
      ['buyers', '2026-12-17T01:30:00.000Z'],
      ['questions', '2026-09-24'],
      ['errors', '2026-09-25T01:30:00.000Z'],
      ['guests', '2026-11-24T01:30:00.000Z'],
    ])
    expect(result).toEqual({ visitorSalts: 1, passwordLinks: 2, reminderRecords: 3, buyerEmails: 5, assistantQuestions: 6, appErrors: 7, guests: 4 })
  })
})
