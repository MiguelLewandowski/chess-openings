'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui'
import { openPaymentPage } from '@/app/actions/purchase.actions'
import { format } from '@/i18n/format'
import { useI18n } from '@/i18n/client'
import type { Country } from '@/lib/countries'
import type { PurchaseProblem } from '@/lib/purchase'

// Nothing is chosen beforehand: a guess that went unnoticed would be found out only by the card.
export function BuyForm({ course, price, countries, children }: { course: string; price: string; countries: Country[]; children: ReactNode }) {
  const { purchase: t } = useI18n().t
  const [country, setCountry] = useState('')
  const [problem, setProblem] = useState<PurchaseProblem | null>(null)
  const [leaving, setLeaving] = useState(false)

  const pay = async () => {
    setLeaving(true)
    setProblem(null)
    const answer = await openPaymentPage(course, country).catch(() => ({ problem: 'UNKNOWN' as const }))
    if ('url' in answer) return window.location.assign(answer.url)
    setLeaving(false)
    setProblem(answer.problem)
  }

  return (
    <form
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault()
        void pay()
      }}
    >
      <label htmlFor="country" className="mb-1.5 block text-body text-ink-700">
        {t.country}
      </label>
      <select
        id="country"
        name="country"
        required
        autoComplete="country"
        value={country}
        onChange={(event) => {
          setCountry(event.target.value)
          setProblem(null)
        }}
        className="h-12 w-full min-w-0 rounded-[3px] border border-border-strong bg-paper px-3 text-body text-ink-900 focus:outline-none focus-visible:shadow-focus"
      >
        <option value="" disabled>
          {t.choose}
        </option>
        {countries.map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
      {/* Whose account gets the course matters only to who can buy it: the reason takes its place. */}
      {problem ? (
        <p role="alert" className="mt-4 border-l-2 border-border-strong pl-3 text-body leading-snug text-ink-900">
          {format(t.problems[problem], { country: countries.find(({ code }) => code === country)?.name ?? '' })}
        </p>
      ) : (
        children
      )}
      <Button type="submit" size="lg" disabled={leaving} className="mt-4 w-full">
        {leaving ? t.opening : format(t.pay, { price })}
      </Button>
    </form>
  )
}
