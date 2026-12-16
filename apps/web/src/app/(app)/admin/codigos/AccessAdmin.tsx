'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Loader2 } from 'lucide-react'
import type { AccessMode } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { changeCourseAccess, generateAccessCodes, setCourseAccessMode } from '@/app/actions/access.actions'
import { accessCodesCsv, type CsvAccessCode } from '@/lib/access-codes-csv'
import { useI18n } from '@/i18n/client'
import { plural } from '@/i18n/format'


const inputClass =
  'h-10 w-full rounded-[8px] border border-border-default bg-surface-app px-3 text-caption text-ink-900 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent'
const labelClass = 'block text-caption font-semibold text-ink-700 mb-1.5'

function Feedback({ message }: { message: { ok: boolean; text: string } | null }) {
  if (!message) return null
  return (
    <p role={message.ok ? 'status' : 'alert'} className={`mt-3 text-caption font-medium ${message.ok ? 'text-success-strong' : 'text-danger'}`}>
      {message.text}
    </p>
  )
}

export function AccessModeForm({ course, mode, freeLessonCount }: { course: string; mode: AccessMode; freeLessonCount: number }) {
  const { admin } = useI18n().t.access
  const router = useRouter()
  const [selected, setSelected] = useState<AccessMode>(mode)
  const [free, setFree] = useState(String(freeLessonCount))
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        startTransition(async () => {
          const result = await setCourseAccessMode(course, selected, Number(free) || 0)
          setMessage(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error })
          router.refresh()
        })
      }}
    >
      <fieldset className="flex gap-2">
        <legend className="sr-only">{admin.course}</legend>
        {(['FREE', 'PAID'] as const).map((value) => (
          <label
            key={value}
            className={`inline-flex h-10 items-center gap-2 rounded-[8px] border px-4 text-caption font-semibold cursor-pointer ${
              selected === value ? 'border-accent bg-accent-soft text-accent' : 'border-border-default text-ink-700'
            }`}
          >
            <input type="radio" name="mode" value={value} checked={selected === value} onChange={() => setSelected(value)} className="sr-only" />
            {value === 'PAID' ? admin.paid : admin.free}
          </label>
        ))}
      </fieldset>
      <div className="w-32">
        <label htmlFor="free-lessons" className={labelClass}>
          {admin.sampleLessons}
        </label>
        <input id="free-lessons" type="number" min={0} max={100} value={free} onChange={(e) => setFree(e.target.value)} className={inputClass} />
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : admin.saveMode}
      </Button>
      <div className="basis-full">
        <Feedback message={message} />
      </div>
    </form>
  )
}

function downloadCsv(codes: readonly CsvAccessCode[], fileName: string) {
  const blob = new Blob([accessCodesCsv(codes, window.location.origin)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export function CodesCsvButton({ codes, fileName }: { codes: readonly CsvAccessCode[]; fileName: string }) {
  const { admin } = useI18n().t.access
  return (
    <Button type="button" variant="secondary" size="sm" onClick={() => downloadCsv(codes, fileName)}>
      <Download className="h-4 w-4" aria-hidden />
      {admin.downloadCsv}
    </Button>
  )
}

export function GenerateCodesForm({ course }: { course: string }) {
  const { t, locale } = useI18n()
  const { admin } = t.access
  const router = useRouter()
  const [count, setCount] = useState('100')
  const [maxUses, setMaxUses] = useState('1')
  const [validDays, setValidDays] = useState('')
  const [note, setNote] = useState('')
  const [batch, setBatch] = useState<CsvAccessCode[]>([])
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <form
      className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        startTransition(async () => {
          const uses = Number(maxUses) || 1
          const result = await generateAccessCodes({ course, count: Number(count) || 0, maxUses: uses, validDays: Number(validDays) || null, note })
          if (!result.ok) {
            setMessage({ ok: false, text: result.error })
            return
          }
          setBatch(result.codes.map((code) => ({ code, maxUses: uses, usedCount: 0, expiresAt: null, note: note || null })))
          setMessage({ ok: true, text: plural(locale, result.codes.length, admin.generated) })
          router.refresh()
        })
      }}
    >
      <div>
        <label htmlFor="code-count" className={labelClass}>{admin.count}</label>
        <input id="code-count" type="number" min={1} max={1000} value={count} onChange={(e) => setCount(e.target.value)} className={inputClass} />
      </div>
      <div>
        <label htmlFor="code-uses" className={labelClass}>{admin.maxUses}</label>
        <input id="code-uses" type="number" min={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} className={inputClass} />
      </div>
      <div>
        <label htmlFor="code-days" className={labelClass}>{admin.validDays}</label>
        <input id="code-days" type="number" min={1} value={validDays} onChange={(e) => setValidDays(e.target.value)} className={inputClass} />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor="code-note" className={labelClass}>{admin.note}</label>
        <input id="code-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </div>
      <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : admin.generate}
        </Button>
        {batch.length > 0 && <CodesCsvButton codes={batch} fileName={`codigos-${course}-novos.csv`} />}
      </div>
      <div className="sm:col-span-3">
        <Feedback message={message} />
      </div>
    </form>
  )
}

export function CourseAccessForm({ course }: { course: string }) {
  const { admin } = useI18n().t.access
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const run = (action: 'grant' | 'revoke') =>
    startTransition(async () => {
      const result = await changeCourseAccess(action, email, course)
      setMessage(result.ok ? { ok: true, text: result.message } : { ok: false, text: result.error })
    })

  return (
    <form
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault()
        run('grant')
      }}
    >
      <label htmlFor="access-email" className={labelClass}>{admin.email}</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input id="access-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
        <Button type="submit" disabled={pending} className="shrink-0 whitespace-nowrap">{admin.grant}</Button>
        <Button type="button" variant="secondary" disabled={pending || !email} className="shrink-0 whitespace-nowrap" onClick={() => run('revoke')}>
          {admin.revoke}
        </Button>
      </div>
      <Feedback message={message} />
    </form>
  )
}
