import { Injectable, Logger } from '@nestjs/common'
import { createTransport, type Transporter } from 'nodemailer'
import type { IMailer, MailMessage } from '@chess-openings/domain'
import { getMailFrom, getSmtpConfig } from '../../common/env'

// Injection token: there are two mailers, picked by environment in AuthModule.
export const MAILER = Symbol('MAILER')

// Production only. The SMTP settings are read on the first e-mail, not at boot: a missing
// variable must not take the whole API down, only fail (loudly, in the log) the e-mail itself.
@Injectable()
export class SmtpMailer implements IMailer {
  private transporter: Transporter | null = null

  async send({ to, subject, text, html, headers }: MailMessage): Promise<void> {
    if (!this.transporter) {
      const { host, port, user, pass } = getSmtpConfig()
      // 465 speaks TLS from the start; any other port (587) upgrades with STARTTLS.
      this.transporter = createTransport({ host, port, secure: port === 465, auth: { user, pass } })
    }
    await this.transporter.sendMail({ from: getMailFrom(), to, subject, text, html, headers })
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
