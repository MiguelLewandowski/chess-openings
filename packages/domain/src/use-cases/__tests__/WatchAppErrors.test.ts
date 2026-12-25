import { beforeEach, describe, expect, it } from 'vitest'
import type { UntoldError } from '../../entities/AppErrorAlert'
import { CONTACT_EMAIL } from '../../entities/PreviewNote'
import type { AppErrorOccurrence, IAppErrorRepository } from '../../repositories/IAppErrorRepository'
import type { MailMessage } from '../../services/IMailer'
import { MAX_NEW_ERRORS_PER_DAY, RecordAppError, TellHouseOfErrors, type ReportedFailure } from '../WatchAppErrors'

const NOON = new Date('2026-12-24T15:00:00Z') // 12:00 in Brasília
const at = (minutes: number) => new Date(NOON.getTime() + minutes * 60_000)

interface Row extends UntoldError { fingerprint: string; days: string[]; persons: Set<string>; solved: boolean }

class FakeErrors implements IAppErrorRepository {
  rows: Row[] = []
  known = 0
  isKnown = async (fingerprint: string) => this.rows.some((row) => row.fingerprint === fingerprint)
  countNewSince = async () => this.known + this.rows.length
  async add({ failure, at: when, day, person }: AppErrorOccurrence) {
    let row = this.rows.find((known) => known.fingerprint === failure.fingerprint)
    if (!row) {
      row = { id: String(this.rows.length), fingerprint: failure.fingerprint, place: failure.place, firstSeenAt: when, people: 0, total: 0, toldAt: null, returnedAt: null, days: [], persons: new Set(), solved: false }
      this.rows.push(row)
    }
    if (row.solved) Object.assign(row, { solved: false, returnedAt: when })
    row.total++
    row.days.push(day)
    if (person) row.persons.add(`${day} ${person}`)
    row.people = row.persons.size
  }
  findUntold = async () => this.rows.filter((row) => !row.solved && (!row.toldAt || row.returnedAt)).map((row) => ({ ...row }))
  alertsSince = async (date: Date) => [...new Set(this.rows.flatMap((row) => (row.toldAt && row.toldAt >= date ? [row.toldAt.getTime()] : [])))].map((time) => new Date(time))
  async claimAlert(error: UntoldError, now: Date) {
    const row = this.rows.find(({ id }) => id === error.id)
    if (!row || row.toldAt?.getTime() !== error.toldAt?.getTime()) return false
    row.toldAt = now
    return true
  }
  async releaseAlert(error: UntoldError) {
    for (const row of this.rows) if (row.id === error.id) row.toldAt = error.toldAt
  }
}

let errors: FakeErrors
let outbox: MailMessage[]
let mailDown: boolean
let now: Date

beforeEach(() => {
  errors = new FakeErrors()
  outbox = []
  mailDown = false
  now = NOON
})

const reported = (failure: Partial<ReportedFailure> = {}): ReportedFailure => ({ origin: 'action', place: 'registerAction', kind: 'Error', message: 'boom', at: now, who: '1.1.1.1', ...failure })
const hash = async (day: string, who: string) => ({ visitor: `${day}-${who}`, address: '' })
const record = (failure: Partial<ReportedFailure> = {}) => new RecordAppError(errors, { hash }).execute(reported(failure))
const house = () =>
  new TellHouseOfErrors(
    errors,
    {
      send: async (mail) => {
        if (mailDown) throw new Error('no mail server')
        outbox.push(mail)
      },
    },
    () => now,
  )
const tell = (teller = house()) => teller.execute('https://site.example/')

describe('RecordAppError', () => {
  it('counts the same failure once in the list, with its times and different people', async () => {
    await record()
    await record({ who: '2.2.2.2' })
    await record({ who: '2.2.2.2' })
    expect(errors.rows).toHaveLength(1)
    expect(errors.rows[0]).toMatchObject({ total: 3, people: 2 })
  })

  it('leaves the noise out', async () => {
    expect(await record({ kind: 'AbortError' })).toEqual({ recorded: false })
    expect(errors.rows).toEqual([])
  })

  it('stops taking new ones past the limit of the day, and goes on counting the known', async () => {
    await record()
    errors.known = MAX_NEW_ERRORS_PER_DAY
    expect(await record({ message: 'another' })).toEqual({ recorded: false })
    expect(await record()).toEqual({ recorded: true })
    expect(errors.rows).toHaveLength(1)
  })
})

describe('TellHouseOfErrors', () => {
  it('sends one short e-mail about a new error, and nothing when it happens again', async () => {
    await record()
    await record({ who: '2.2.2.2' })
    expect(await tell()).toBe(1)
    await record()
    now = at(24 * 60)
    expect(await tell()).toBe(0)

    expect(outbox).toHaveLength(1)
    expect(outbox[0]).toMatchObject({ to: CONTACT_EMAIL, subject: 'Algo quebrou no site: criando a conta' })
    expect(outbox[0].text).toContain('2 pessoas, desde 24/12 às 12:00.')
    expect(outbox[0].text).toContain('https://site.example/admin/erros')
    expect(outbox[0].text).not.toContain('boom')
  })

  it('joins in one e-mail what breaks within the hour of the last', async () => {
    await record()
    await tell()
    now = at(10)
    await record({ place: '/lessons/[lessonId]' })
    await record({ place: '/painel' })
    expect(await tell()).toBe(0)
    now = at(60)
    expect(await tell()).toBe(2)
    expect(outbox).toHaveLength(2)
    expect(outbox[1].subject).toBe('2 coisas quebraram no site')
    expect(outbox[1].text).toContain('Estudando uma lição: 1 pessoa, desde 24/12 às 12:10.')
  })

  it('sends five a day at most, and the rest the next day', async () => {
    for (let hour = 0; hour < 8; hour++) {
      now = at(hour * 61)
      await record({ message: `other ${'abcdefgh'[hour]}` })
      await tell()
    }
    expect(outbox).toHaveLength(5)
    now = at(13 * 60)
    expect(await tell()).toBe(3)
  })

  it('tells again of one that came back after being solved, but not on the same day', async () => {
    await record()
    await tell()
    errors.rows[0].solved = true
    now = at(120)
    await record()
    expect(await tell()).toBe(0)
    now = at(13 * 60)
    expect(await tell()).toBe(1)
    expect(outbox[1].text).toContain('voltou')
    now = at(48 * 60)
    expect(await tell()).toBe(0)
  })

  it('tries again when the e-mail did not leave', async () => {
    const teller = house()
    await record()
    mailDown = true
    await expect(tell(teller)).rejects.toThrow('no mail server')
    mailDown = false
    now = at(5)
    expect(await tell(teller)).toBe(0)
    now = at(60)
    expect(await tell(teller)).toBe(1)
  })

  // The scheduler runs every five minutes: a whole bad day is 288 chances of sending.
  const allDay = async (each: (minute: number) => Promise<void>, teller = house()) => {
    const midnight = at(-12 * 60).getTime()
    for (let minute = 0; minute < 24 * 60; minute += 5) {
      now = new Date(midnight + minute * 60_000)
      await each(minute)
      await tell(teller).catch(() => 0)
    }
  }

  it('one error that repeats all day long is one e-mail', async () => {
    await allDay(() => record().then(() => {}))
    expect(errors.rows[0].total).toBe(288)
    expect(outbox).toHaveLength(1)
  })

  it('lists five activities at most, one line each', async () => {
    for (const place of ['/painel', '/lessons/[lessonId]', '/openings/[slug]', '/treino', '/admin/cursos', '/login', '/register']) for (const kind of ['TypeError', 'RangeError']) await record({ place, kind })
    await tell()
    expect(outbox[0].subject).toBe('14 coisas quebraram no site')
    expect(outbox[0].text.match(/: 2 erros, desde /g)).toHaveLength(5)
    expect(outbox[0].text).toContain('E mais 4 na lista.')
  })

  it('a hundred different errors at once are one short e-mail', async () => {
    const letters = [...'abcdefghij']
    await allDay(async (minute) => {
      if (minute === 0) for (const a of letters) for (const b of letters) await record({ kind: `Error${a}${b}` })
      if (minute === 5) await record({ kind: 'ErrorLate' })
    })
    expect(errors.rows).toHaveLength(100)
    expect(outbox.map(({ subject }) => subject)).toEqual(['100 coisas quebraram no site'])
    expect(outbox[0].text).toMatch(/: 100 erros, desde /)
    expect(outbox[0].text.split('\n').filter(Boolean).length).toBeLessThanOrEqual(10)
  })

  it('a new error every five minutes, all day, is five e-mails', async () => {
    await allDay(async (minute) => void (await record({ kind: `Error${String.fromCharCode(97 + Math.floor(minute / 130))}${String.fromCharCode(97 + ((minute / 5) % 26))}` })))
    expect(errors.rows).toHaveLength(MAX_NEW_ERRORS_PER_DAY)
    expect(outbox).toHaveLength(5)
  })

  it('a mail server that delivers and answers with a failure does not repeat the e-mail all day', async () => {
    let sent = 0
    const broken = new TellHouseOfErrors(errors, { send: async () => { sent++; throw new Error('timeout') } }, () => now)
    await record()
    await allDay(async () => {}, broken)
    expect(sent).toBe(5)
  })

  it('two at the same time send one', async () => {
    await record()
    await Promise.all([tell(), tell()])
    expect(outbox).toHaveLength(1)
  })
})
