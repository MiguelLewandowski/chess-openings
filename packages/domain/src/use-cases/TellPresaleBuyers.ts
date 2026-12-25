import { NOTICE_ASKED_MS, NOTICE_RETRY_MS, NOTICE_TURN_MS } from '../entities/ArrivalNotice'
import { courseArrivedEmail, courseLink, redeemLink } from '../entities/CourseSale'
import type { Language } from '../entities/Language'
import type { IArrivalNoticeRepository } from '../repositories/IArrivalNoticeRepository'
import { MailNotSentError, type IMailer } from '../services/IMailer'

export class CourseNotReadyError extends Error {
  constructor() {
    super('Este curso ainda não está pronto e publicado.')
    this.name = 'CourseNotReadyError'
  }
}

// The e-mail may be opened on a device that never chose a language. Portuguese has no prefix.
const siteIn = (language: Language, webOrigin: string): string => webOrigin.replace(/\/+$/, '') + (language === 'pt' ? '' : `/${language}`)

// Tells whoever bought a course in its presale that it arrived, once per purchase. The administrator
// asks; the e-mails leave one by one after that, and what failed is tried again later.
export class TellPresaleBuyers {
  constructor(
    private readonly notices: IArrivalNoticeRepository,
    private readonly mailer: IMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // `unsure`: also the ones that may have left already.
  async ask(course: string, { unsure }: { unsure: boolean }): Promise<void> {
    if (!(await this.notices.findArrived(course))) throw new CourseNotReadyError()
    await this.notices.ask(course, this.now(), unsure ? this.before(NOTICE_TURN_MS) : null)
  }

  findToTell(): Promise<{ paymentId: string; course: string }[]> {
    return this.notices.findToTell(this.before(NOTICE_ASKED_MS), this.before(NOTICE_RETRY_MS))
  }

  async execute({ paymentId, course, webOrigin }: { paymentId: string; course: string; webOrigin: string }): Promise<void> {
    // Taken off the shelf meanwhile: the notice waits for the course.
    const arrived = await this.notices.findArrived(course)
    if (!arrived) return
    const notice = await this.notices.claim(paymentId, this.now(), this.before(NOTICE_ASKED_MS), this.before(NOTICE_RETRY_MS))
    if (!notice) return
    const { email, language, code } = notice
    const { name, firstLessonId } = arrived
    const base = siteIn(language, webOrigin)
    const page = firstLessonId ? `${base}/lessons/${firstLessonId}` : courseLink(base, course)
    try {
      const mail = courseArrivedEmail(language, { courseName: name, code, link: code ? redeemLink(base, code) : page, toLesson: !code && firstLessonId !== null })
      await this.mailer.send({ to: email, ...mail })
    } catch (error) {
      // After any other failure the message may be on its way: the turn stays taken.
      if (error instanceof MailNotSentError) await this.notices.setFailed(paymentId, this.now())
      throw error
    }
    await this.notices.setTold(paymentId, this.now())
  }

  private before(ms: number): Date {
    return new Date(this.now().getTime() - ms)
  }
}
