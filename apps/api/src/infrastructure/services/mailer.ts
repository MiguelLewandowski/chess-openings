import { Injectable, Logger } from '@nestjs/common'
import { setTimeout as sleep } from 'node:timers/promises'
import { createTransport, type Transporter } from 'nodemailer'
import { MailNotSentError, type IMailer, type MailMessage } from '@chess-openings/domain'
import { getMailFrom, getSmtpConfig } from '../../common/env'

// Injection token: there are two mailers, picked by environment in AuthModule.
export const MAILER = Symbol('MAILER')

// How long to wait before each new try. Short: whoever forgot the password is waiting.
const RETRY_WAITS_MS = [2_000, 10_000]

// Whether the message certainly did not leave: no conversation with the server ever started, or it
// answered "not now" (4xx). After any other failure the message may be on its way, and trying again
// could deliver it twice.
function neverLeft(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const { code, syscall, timeoutType, responseCode } = error as Error & { code?: string; syscall?: string; timeoutType?: string; responseCode?: number }
  if (responseCode !== undefined) return responseCode >= 400 && responseCode < 500
  return code === 'EDNS' || syscall === 'connect' || timeoutType === 'CONNECT_TIMEOUT' || timeoutType === 'GREETING_TIMEOUT'
}

// Refused for good: also certain that it did not leave.
function refused(error: unknown): boolean {
  const { code, responseCode } = (error ?? {}) as { code?: string; responseCode?: number }
  return responseCode !== undefined || code === 'EAUTH' || code === 'ETLS'
}

// The codes stay: they are all the log says about a failure.
function notSent(error: unknown): MailNotSentError {
  const { message, code, responseCode } = (error ?? {}) as { message?: string; code?: string; responseCode?: number }
  return Object.assign(new MailNotSentError(message ?? 'not sent'), { code, responseCode })
}

// Production only. The SMTP settings are read on the first e-mail, not at boot: a missing
// variable must not take the whole API down, only fail (loudly, in the log) the e-mail itself.
@Injectable()
export class SmtpMailer implements IMailer {
  private transporter: Transporter | null = null

  async send({ to, subject, text, html, headers }: MailMessage): Promise<void> {
    const transporter = this.connect()
    for (let attempt = 0; ; attempt++) {
      try {
        await transporter.sendMail({ from: getMailFrom(), to, subject, text, html, headers })
        return
      } catch (error) {
        if (attempt >= RETRY_WAITS_MS.length || !neverLeft(error)) throw neverLeft(error) || refused(error) ? notSent(error) : error
        await sleep(RETRY_WAITS_MS[attempt])
      }
    }
  }

  private connect(): Transporter {
    if (this.transporter) return this.transporter
    try {
      const { host, port, user, pass } = getSmtpConfig()
      // 465 speaks TLS from the start; any other port (587) upgrades with STARTTLS.
      return (this.transporter = createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 60_000 }))
    } catch (error) {
      throw notSent(error)
    }
  }
}

// Development and tests: nothing leaves the machine. The message is kept in memory (the e2e
// suite reads it) and written to the log, where a developer copies the link from.
@Injectable()
export class DevMailer implements IMailer {
  private readonly logger = new Logger('DevMailer')
  readonly outbox: MailMessage[] = []

  async send(mail: MailMessage): Promise<void> {
    this.outbox.push(mail)
    this.logger.log(`E-mail not sent (dev) to ${mail.to} — ${mail.subject}\n${mail.text}`)
  }
}

export const mailerProvider = {
  provide: MAILER,
  useFactory: (): IMailer => (process.env.NODE_ENV === 'production' ? new SmtpMailer() : new DevMailer()),
}
