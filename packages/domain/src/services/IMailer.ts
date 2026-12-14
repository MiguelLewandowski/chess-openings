export interface MailMessage {
  to: string
  subject: string
  text: string
}

export interface IMailer {
  send(mail: MailMessage): Promise<void>
}
