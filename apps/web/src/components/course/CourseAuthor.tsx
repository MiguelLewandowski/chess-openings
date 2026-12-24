import type { CourseAuthor as Author, Language } from '@chess-openings/domain'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { linkLabel } from '@/lib/buy-link'

// Who wrote the course: a few lines and where else to find them. The picture is beside the title
// of the course (BookOpening), in the same screen: not again here.
export function CourseAuthor({ author, language, t }: { author: Author | null; language: Language; t: Messages['access']['author'] }) {
  if (!author || (!author.bio && author.links.length === 0)) return null
  return (
    <section aria-labelledby="autor-do-curso">
      <h2 id="autor-do-curso" className="font-display text-sub font-semibold leading-tight text-ink-900 [overflow-wrap:anywhere]">
        {format(t.about, { author: author.name })}
      </h2>
      {author.bio && (
        <p lang={language} className="mt-2 max-w-[62ch] whitespace-pre-line text-body leading-snug text-ink-800">
          {author.bio}
        </p>
      )}
      {author.links.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          {author.links.map((link) => (
            <li key={link}>
              <a href={link} target="_blank" rel="noopener" className="link-pen text-body [overflow-wrap:anywhere]">
                {linkLabel(link)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
