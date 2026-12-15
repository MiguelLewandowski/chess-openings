import { Module } from '@nestjs/common'
import { MAILER, mailerProvider } from './services/mailer'

// One mailer for the whole API: the password reset and the study reminder share the SMTP
// connection, and in tests a single dev outbox holds every e-mail.
@Module({
  providers: [mailerProvider],
  exports: [MAILER],
})
export class MailerModule {}
