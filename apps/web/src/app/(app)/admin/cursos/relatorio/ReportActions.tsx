'use client'

import { useState, useTransition } from 'react'
import type { CourseMonth } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { exportCourse } from '@/app/actions/course.actions'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { courseMonthCsv } from '@/lib/course-month'
import { downloadText } from '@/lib/download'

export function PrintAndCsv({ course, month, report }: { course: string; month: string; report: CourseMonth & { name: string } }) {
  const text = useI18n().t.courses.report
  return (
    <div className="flex flex-wrap gap-3 print:hidden">
      <Button type="button" onClick={() => window.print()}>
        {text.print}
      </Button>
      <Button type="button" variant="secondary" onClick={() => downloadText(courseMonthCsv(report, month, text), `${course}-${month}.csv`, 'text/csv')}>
        {text.csv}
      </Button>
    </div>
  )
}

// One file for each path of the course.
export function CourseFiles({ files }: { files: readonly { slug: string; name: string }[] }) {
  const text = useI18n().t.courses.report
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-3">
        {files.map(({ slug, name }) => (
          <Button
            key={slug}
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const pgn = await exportCourse(slug)
                setFailed(pgn === null)
                if (pgn !== null) downloadText(pgn, `${slug}.pgn`, 'application/x-chess-pgn')
              })
            }
          >
            {files.length === 1 ? text.pgn : format(text.pgnOf, { name })}
          </Button>
        ))}
      </div>
      {failed && (
        <p role="alert" className="text-caption font-medium text-danger">
          {text.pgnFailed}
        </p>
      )}
    </div>
  )
}
