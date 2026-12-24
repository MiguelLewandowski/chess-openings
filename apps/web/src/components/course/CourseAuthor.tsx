import type { CourseAuthor as Author, Language } from '@chess-openings/domain'
import type { Messages } from '@/i18n/messages'
import { linkLabel } from '@/lib/buy-link'

// Who wrote the course: the picture, the name, a few lines and where else to find them.
export function CourseAuthor({ author, language, t, className }: { author: Author | null; language: Language; t: Messages['access']['author']; className?: string }) {
  if (!author) return null
  return (
    <section aria-labelledby="autor-do-curso" className={className}>
      <div className="flex items-start gap-4">
        {author.photo && (
          // eslint-disable-next-line @next/next/no-img-element -- a data: address: there is nothing to optimize
          <img src={author.photo} alt="" width={80} height={80} className="h-20 w-20 shrink-0 rounded-[2px] border border-border-default object-cover" />
        )}
        <div className="min-w-0">
          <p className="text-caption text-ink-600">{t.label}</p>
          <h2 id="autor-do-curso" className="font-display text-title font-semibold leading-tight text-ink-900 [overflow-wrap:anywhere]">
            {author.name}
          </h2>
          {author.bio && (
            <p lang={language} className="mt-1 max-w-[62ch] whitespace-pre-line text-body leading-relaxed text-ink-700">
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
        </div>
      </div>
    </section>
  )
}
