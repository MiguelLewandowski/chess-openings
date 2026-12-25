import { LinkedText } from '@/components/legal/LinkedText'
import { format } from '@/i18n/format'
import { CONTACT_EMAIL, contactMail } from '@/lib/contact'

/** Whom to write to about a code that opens nothing, with the code already in the subject. */
export function CodeHelp({ text, code, subject }: { text: string; code: string; subject: string }) {
  return (
    <LinkedText
      text={text}
      links={{
        contact: (
          <a href={contactMail({ subject: format(subject, { code }) })} className="font-semibold underline underline-offset-4 [overflow-wrap:anywhere]">
            {CONTACT_EMAIL}
          </a>
        ),
      }}
    />
  )
}
