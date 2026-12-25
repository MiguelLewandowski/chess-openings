'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui'
import { savePrice, stopSelling } from '@/app/actions/checkout-admin.actions'
import { centsOf, typedAmount } from '@/lib/money'
import type { AdminCheckout, AdminPrice } from '@/lib/money-back'
import { useI18n } from '@/i18n/client'
import { Feedback, Field, fieldClass } from './OfferForm'

// What the house charges for the course. `price` null: it is not sold here.
export function PriceForm({ course, price, mode }: { course: string; price: AdminPrice | null; mode: AdminCheckout['mode'] }) {
  const text = useI18n().t.checkoutAdmin.price
  const router = useRouter()
  const [message, setMessage] = useState<Awaited<ReturnType<typeof savePrice>> | null>(null)
  const [pending, startTransition] = useTransition()
  const delivers = message?.code === 'PRESALE_DELIVERY'
  const run = (change: () => ReturnType<typeof savePrice>) =>
    startTransition(async () => {
      const result = await change()
      setMessage(result)
      if (result.ok) router.refresh()
    })

  return (
    <form
      className="mt-5 space-y-5"
      // What was read no longer describes what would be saved.
      onChange={() => setMessage(null)}
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const value = (name: string) => String(data.get(name) ?? '').trim()
        // What was typed and is no price goes as NaN, so it is refused instead of ignored.
        const cents = (name: string) => centsOf(value(name)) ?? Number.NaN
        run(() =>
          savePrice(course, {
            amount: cents('amount'),
            presaleAmount: value('presaleAmount') ? cents('presaleAmount') : null,
            presaleEndsOn: value('presaleEndsOn') || null,
            arrivesOn: value('arrivesOn') || null,
          }, delivers),
        )
      }}
    >
      <p className="text-body text-ink-700">{text.modes[mode]}</p>
      {price?.calledOffAt && <p className="text-body text-ink-900">{text.calledOff}</p>}
      <Field id="amount" label={text.amount}>
        <input id="amount" name="amount" inputMode="decimal" required maxLength={10} autoComplete="off" defaultValue={typedAmount(price?.amount)} className={fieldClass} />
      </Field>
      <Field id="arrivesOn" label={text.arrives} hint={text.arrivesHint}>
        <input id="arrivesOn" name="arrivesOn" type="date" defaultValue={price?.arrivesOn ?? ''} className={fieldClass} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="presaleAmount" label={text.presaleAmount}>
          <input id="presaleAmount" name="presaleAmount" inputMode="decimal" maxLength={10} autoComplete="off" defaultValue={typedAmount(price?.presaleAmount)} className={fieldClass} />
        </Field>
        <Field id="presaleEndsOn" label={text.presaleEnds} hint={text.presaleHint}>
          <input id="presaleEndsOn" name="presaleEndsOn" type="date" defaultValue={price?.presaleEndsOn ?? ''} className={fieldClass} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {delivers ? text.deliver : text.save}
        </Button>
        {price && !price.calledOffAt && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => stopSelling(course))}>
            {text.stop}
          </Button>
        )}
        {price && !price.calledOffAt && mode !== 'OFF' && (
          <Link href={`/comprar/${course}`} className="link-pen text-body">
            {text.see}
          </Link>
        )}
      </div>
      <Feedback message={message} />
    </form>
  )
}
