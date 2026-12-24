import { Injectable, Logger } from '@nestjs/common'
import { setTimeout as sleep } from 'node:timers/promises'
import { createTransport, type Transporter } from 'nodemailer'
import type { IMailer, MailMessage } from '@chess-openings/domain'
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

// Production only. The SMTP settings are read on the first e-mail, not at boot: a missing
// variable must not take the whole API down, only fail (loudly, in the log) the e-mail itself.
@Injectable()
export class SmtpMailer implements IMailer {
  private transporter: Transporter | null = null

  async send({ to, subject, text, html, headers }: MailMessage): Promise<void> {
    if (!this.transporter) {
      const { host, port, user, pass } = getSmtpConfig()
      // 465 speaks TLS from the start; any other port (587) upgrades with STARTTLS.
      this.transporter = createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 60_000 })
    }
    for (let attempt = 0; ; attempt++) {
      try {
        await this.transporter.sendMail({ from: getMailFrom(), to, subject, text, html, headers })
        return
      } catch (error) {
        if (attempt >= RETRY_WAITS_MS.length || !neverLeft(error)) throw error
        await sleep(RETRY_WAITS_MS[attempt])
      }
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
