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
