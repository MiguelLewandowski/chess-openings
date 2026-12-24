import Link from 'next/link'
import { cn } from '@/lib/cn'

// The row that picks which course an admin page is about: `?curso=` on the page's own address.
export function CourseTabs({
  label,
  basePath,
  selected,
  courses,
}: {
  label: string
  basePath: string
  selected?: string
  courses: readonly { course: string; name: string; note: string }[]
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2 print:hidden">
      {courses.map(({ course, name, note }) => (
        <Link
          key={course}
          href={`${basePath}?curso=${encodeURIComponent(course)}`}
          aria-current={course === selected ? 'page' : undefined}
          className={cn(
            'inline-flex items-center gap-2 min-h-9 py-1 px-3.5 rounded-[18px] border text-caption font-semibold transition-colors',
            course === selected
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-border-default bg-surface-card text-ink-700 hover:border-border-strong',
          )}
        >
          {name}
          <span className="font-normal text-ink-500">{note}</span>
        </Link>
      ))}
    </nav>
  )
}
