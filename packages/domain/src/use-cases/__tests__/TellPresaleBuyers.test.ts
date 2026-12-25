import { beforeEach, describe, expect, it } from 'vitest'
import { noticeStep, type NoticeTimes } from '../../entities/ArrivalNotice'
import type { ArrivalNotice, ArrivedCourse, IArrivalNoticeRepository } from '../../repositories/IArrivalNoticeRepository'
import { MailNotSentError, type MailMessage } from '../../services/IMailer'
import { CourseNotReadyError, TellPresaleBuyers } from '../TellPresaleBuyers'

const COURSE = 'siciliana'
const ORIGIN = 'https://casa.example/'
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const UNTOLD: NoticeTimes = { arrivalAskedAt: null, arrivalSendingAt: null, arrivalFailedAt: null, arrivalToldAt: null }

type Row = ArrivalNotice & NoticeTimes & { kept: boolean }

class FakeNotices implements IArrivalNoticeRepository {
  arrived: ArrivedCourse | null = { name: 'The Sicilian', firstLessonId: 'lesson-1' }
  rows = new Map<string, Row>()

  add(id: string, over: Partial<Row> = {}) {
    this.rows.set(id, { email: `${id}@example.com`, language: 'en', code: null, kept: true, ...UNTOLD, ...over })
  }
  private change = (id: string, over: Partial<NoticeTimes>) => void this.rows.set(id, { ...this.rows.get(id)!, ...over })
  private isDue = (row: Row, askedSince: Date, failedBefore: Date) =>
    row.kept && !row.arrivalToldAt && !row.arrivalSendingAt && row.arrivalAskedAt !== null && row.arrivalAskedAt >= askedSince && (!row.arrivalFailedAt || row.arrivalFailedAt < failedBefore)

  findArrived = async () => this.arrived
  ask = async (_: string, now: Date, unsureBefore: Date | null) => {
    for (const [id, row] of this.rows) {
      if (!row.kept || row.arrivalToldAt) continue
      if (!row.arrivalSendingAt || (unsureBefore && row.arrivalSendingAt < unsureBefore)) this.change(id, { arrivalAskedAt: now, arrivalFailedAt: null, arrivalSendingAt: null })
    }
  }
  findToTell = async (askedSince: Date, failedBefore: Date) =>
    [...this.rows].filter(([, row]) => this.isDue(row, askedSince, failedBefore)).map(([paymentId]) => ({ paymentId, course: COURSE }))
  claim = async (id: string, now: Date, askedSince: Date, failedBefore: Date) => {
    const row = this.rows.get(id)!
    if (!this.isDue(row, askedSince, failedBefore)) return null
    this.change(id, { arrivalSendingAt: now })
    return row
  }
  setFailed = async (id: string, now: Date) => this.change(id, { arrivalSendingAt: null, arrivalFailedAt: now })
  setTold = async (id: string, now: Date) => this.change(id, { arrivalToldAt: now })
}

describe('telling the buyers of a presale that the course arrived', () => {
  let now: Date
  let notices: FakeNotices
  let outbox: MailMessage[]
  let failure: Error | null
  let tell: TellPresaleBuyers

  beforeEach(() => {
    now = new Date('2027-03-10T12:00:00Z')
    notices = new FakeNotices()
    outbox = []
    failure = null
    const send = async (mail: MailMessage) => {
      if (failure) throw failure
      outbox.push(mail)
    }
    tell = new TellPresaleBuyers(notices, { send }, () => now)
  })

  const ask = (unsure = false) => tell.ask(COURSE, { unsure })
  const later = (ms: number) => (now = new Date(now.getTime() + ms))
  const run = async () => {
    for (const next of await tell.findToTell()) await tell.execute({ ...next, webOrigin: ORIGIN }).catch(() => undefined)
  }
  const told = () => outbox.map(({ to }) => to)
  const stepOf = (id: string) => noticeStep(notices.rows.get(id)!, now)

  it('sends nothing until it is asked, and then one e-mail to each buyer who kept the course', async () => {
    notices.add('ana')
    notices.add('bia')
    notices.add('returned', { kept: false })
    await run()
    expect(outbox).toEqual([])
    await ask()
    await run()
    await run()
    expect(told()).toEqual(['ana@example.com', 'bia@example.com'])
  })

  it('never tells the same buyer twice: asked again, unpublished and published, or a second presale', async () => {
    notices.add('ana')
    await ask()
    await run()
    notices.arrived = null
    await expect(ask()).rejects.toThrow(CourseNotReadyError)
    notices.arrived = { name: 'The Sicilian', firstLessonId: 'lesson-1' }
    notices.add('late')
    later(90 * 24 * HOUR)
    await ask(true)
    await run()
    expect(told()).toEqual(['ana@example.com', 'late@example.com'])
  })

  it('does not go out while the course is off the shelf, and goes when it is back', async () => {
    notices.add('ana')
    await ask()
    const arrived = notices.arrived
    notices.arrived = null
    await run()
    expect(outbox).toEqual([])
    notices.arrived = arrived
    await run()
    expect(told()).toEqual(['ana@example.com'])
  })

  it('a purchase returned between the button and its turn is not told', async () => {
    notices.add('ana')
    await ask()
    const [next] = await tell.findToTell()
    notices.rows.get('ana')!.kept = false
    await tell.execute({ ...next, webOrigin: ORIGIN })
    expect(outbox).toEqual([])
  })

  it('two at the same time send one e-mail', async () => {
    notices.add('ana')
    await ask()
    await Promise.all([run(), run(), run()])
    expect(outbox).toHaveLength(1)
  })

  describe('when the e-mail does not leave', () => {
    beforeEach(async () => {
      notices.add('ana')
      await ask()
      failure = new MailNotSentError('refused')
      await run()
    })

    it('tries again by itself an hour later, and only for who did not get it', async () => {
      notices.add('told', { arrivalAskedAt: now, arrivalToldAt: now })
      expect(stepOf('ana')).toBe('FAILED')
      failure = null
      later(30 * MINUTE)
      await run()
      expect(outbox).toEqual([])
      later(31 * MINUTE)
      await run()
      expect(told()).toEqual(['ana@example.com'])
      expect(stepOf('ana')).toBe('TOLD')
    })

    it('tries at once when the administrator asks again', async () => {
      failure = null
      await ask()
      expect(stepOf('ana')).toBe('SENDING')
      await run()
      expect(told()).toEqual(['ana@example.com'])
    })

    it('stops after two days', async () => {
      failure = null
      later(49 * HOUR)
      await run()
      expect(outbox).toEqual([])
      expect(stepOf('ana')).toBe('FAILED')
    })
  })

  // The process died, or the mail server went quiet, with the message halfway.
  it('one that may have left is never sent again by itself, only when a person decides', async () => {
    notices.add('ana')
    await ask()
    failure = new Error('socket timeout')
    await run()
    expect(stepOf('ana')).toBe('SENDING')
    failure = null
    later(2 * HOUR)
    await run()
    await ask()
    await run()
    expect(outbox).toEqual([])
    expect(stepOf('ana')).toBe('UNSURE')
    await ask(true)
    await run()
    expect(told()).toEqual(['ana@example.com'])
  })

  it('one being sent right now is not taken from whoever is sending it', async () => {
    notices.add('ana', { arrivalAskedAt: now, arrivalSendingAt: now })
    later(MINUTE)
    await ask(true)
    await run()
    expect(outbox).toEqual([])
  })

  describe('the e-mail', () => {
    const mailFor = async (row: Partial<Row>) => {
      notices.add('ana', row)
      await ask()
      await run()
      return outbox[0]
    }

    it.each([
      ['pt', 'Seu curso chegou: The Sicilian', 'Abrir a primeira lição: https://casa.example/lessons/lesson-1'],
      ['en', 'Your course has arrived: The Sicilian', 'Open the first lesson: https://casa.example/en/lessons/lesson-1'],
      ['es', 'Tu curso llegó: The Sicilian', 'Abrir la primera lección: https://casa.example/es/lessons/lesson-1'],
    ] as const)('in %s, the language of the purchase, opens the first lesson', async (language, subject, action) => {
      const mail = await mailFor({ language })
      expect(mail.subject).toBe(subject)
      expect(mail.text).toContain(action)
    })

    it('without an account, brings the code and the page that takes it', async () => {
      const { text } = await mailFor({ code: 'ABCD-2345-EFGH' })
      expect(text).toContain('Open the course: https://casa.example/en/resgatar/ABCD-2345-EFGH')
      expect(text).toContain('this is your code: ABCD-2345-EFGH')
      expect(text).not.toContain('/lessons/')
    })

    it('opens the page of the course when there is a path to choose first', async () => {
      notices.arrived = { name: 'The Sicilian', firstLessonId: null }
      expect((await mailFor({})).text).toContain('Open the course: https://casa.example/en/openings/siciliana')
    })
  })
})
