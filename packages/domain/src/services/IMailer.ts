export interface MailMessage {
  to: string
  subject: string
  text: string
  // Optional HTML version; `text` is always sent too, for clients that show only plain text.
  html?: string
  headers?: Record<string, string>
}

export interface IMailer {
  send(mail: MailMessage): Promise<void>
}

// What `send` throws when the message certainly did not leave. After any other failure it may be on its
// way, and sending it again could deliver it twice.
export class MailNotSentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MailNotSentError'
  }
}
