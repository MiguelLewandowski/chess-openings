const sendMail = jest.fn()
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail }) }))
const wait = jest.fn().mockResolvedValue(undefined)
jest.mock('node:timers/promises', () => ({ setTimeout: wait }))

import { MailNotSentError } from '@chess-openings/domain'
import { SmtpMailer } from '../src/infrastructure/services/mailer'

const MAIL = { to: 'ana@example.com', subject: 'Senha nova', text: 'link' }
const failure = (details: object) => Object.assign(new Error('failed'), details)

describe('SmtpMailer', () => {
  beforeEach(() => {
    sendMail.mockReset()
    wait.mockClear()
  })

  it.each([
    ['the server refuses the connection', { code: 'ESOCKET', syscall: 'connect' }],
    ['its name does not resolve', { code: 'EDNS' }],
    ['it takes too long to connect', { code: 'ETIMEDOUT', timeoutType: 'CONNECT_TIMEOUT' }],
    ['it says "try later"', { code: 'EENVELOPE', responseCode: 451 }],
  ])('tries again when %s', async (_, details) => {
    sendMail.mockRejectedValueOnce(failure(details)).mockResolvedValueOnce({})
    await new SmtpMailer().send(MAIL)
    expect(sendMail).toHaveBeenCalledTimes(2)
    expect(wait).toHaveBeenCalledWith(2_000)
  })

  it.each([
    ['the connection dropped midway', { code: 'ECONNECTION' }],
    ['the server went quiet midway', { code: 'ETIMEDOUT', timeoutType: 'SOCKET_TIMEOUT' }],
    ['the address does not exist', { code: 'EENVELOPE', responseCode: 550 }],
  ])('does not risk sending twice when %s', async (_, details) => {
    sendMail.mockRejectedValue(failure(details))
    await expect(new SmtpMailer().send(MAIL)).rejects.toThrow('failed')
    expect(sendMail).toHaveBeenCalledTimes(1)
  })

  it.each([
    [true, 'the address does not exist', { code: 'EENVELOPE', responseCode: 550 }],
    [true, 'the password is wrong', { code: 'EAUTH' }],
    [true, 'its name does not resolve', { code: 'EDNS' }],
    [false, 'the connection dropped midway', { code: 'ECONNECTION' }],
    [false, 'the server went quiet midway', { code: 'ETIMEDOUT', timeoutType: 'SOCKET_TIMEOUT' }],
  ])('certain that it did not leave: %s, when %s', async (certain, _, details) => {
    sendMail.mockRejectedValue(failure(details))
    const error = await new SmtpMailer().send(MAIL).catch((e: unknown) => e)
    expect(error instanceof MailNotSentError).toBe(certain)
    expect(error).toMatchObject({ code: details.code })
  })

  it('gives up after three tries, so the caller knows it failed', async () => {
    sendMail.mockRejectedValue(failure({ code: 'EDNS' }))
    await expect(new SmtpMailer().send(MAIL)).rejects.toThrow('failed')
    expect(sendMail).toHaveBeenCalledTimes(3)
  })
})
