'use client'

import { useState, useTransition } from 'react'
import { redeemLink, SALES_PLATFORMS, type SalesPlatform } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { linkProduct, sendSaleCode, unlinkProduct } from '@/app/actions/sale.actions'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { PLATFORM_NAMES, type AdminSale, type SalesPage } from '@/lib/sale-state'

const fieldClass =
  'w-full rounded-[6px] border border-border-default bg-surface-app px-3 py-2 text-body text-ink-900 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent'
const labelClass = 'block text-caption font-semibold text-ink-900 mb-1.5'

type Message = { ok: boolean; text: string }

function useAnswer() {
  const [message, setMessage] = useState<Message | null>(null)
  const [pending, startTransition] = useTransition()
  const run = (change: () => Promise<Message>) => startTransition(async () => setMessage(await change()))
  const feedback = message && (
    <p role={message.ok ? 'status' : 'alert'} className={`text-caption font-medium ${message.ok ? 'text-success-strong' : 'text-danger'}`}>
      {message.text}
    </p>
  )
  return { run, pending, feedback, setMessage }
}

// Sends the code again, to the same address or to a corrected one, or copies its link.
export function SendCode({ sale }: { sale: AdminSale & { code: string } }) {
  const text = useI18n().t.sales
  const { run, pending, feedback, setMessage } = useAnswer()
  const id = `email-${sale.platform}-${sale.orderId}-${sale.productId}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(redeemLink(window.location.origin, sale.code))
      setMessage({ ok: true, text: text.copied })
    } catch {
      setMessage({ ok: false, text: text.failed })
    }
  }

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        const email = String(new FormData(event.currentTarget).get('email') ?? '')
        run(() => sendSaleCode(sale, email))
      }}
    >
      <label htmlFor={id} className={labelClass}>
        {text.email}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input id={id} name="email" type="email" required maxLength={254} autoComplete="off" defaultValue={sale.email ?? ''} className={fieldClass} />
        <Button type="submit" variant="secondary" disabled={pending} className="shrink-0">
          {text.send}
        </Button>
        <Button type="button" variant="ghost" onClick={copy} className="shrink-0">
          {text.copy}
        </Button>
      </div>
      {feedback}
    </form>
  )
}

// Which course each product of a platform opens.
export function ProductLinks({ products, courses }: { products: SalesPage['products']; courses: readonly { course: string; name: string }[] }) {
  const text = useI18n().t.sales
  const { run, pending, feedback } = useAnswer()
  const nameOf = (course: string) => courses.find((c) => c.course === course)?.name ?? course

  return (
    <div className="mt-5 space-y-5">
      {products.length > 0 && (
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {products.map(({ platform, productId, course }) => (
            <li key={`${platform}-${productId}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
              <span className="min-w-0 text-body text-ink-900 [overflow-wrap:anywhere]">
                {PLATFORM_NAMES[platform]} {productId}: {nameOf(course)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                aria-label={format(text.unlinkOf, { product: productId })}
                onClick={() => run(() => unlinkProduct({ platform, productId }))}
              >
                {text.unlink}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const value = (name: string) => String(data.get(name) ?? '').trim()
          run(() => linkProduct({ platform: value('platform') as SalesPlatform, productId: value('productId'), course: value('course') }))
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="platform" className={labelClass}>
              {text.platform}
            </label>
            <select id="platform" name="platform" className={fieldClass}>
              {SALES_PLATFORMS.map((platform) => (
                <option key={platform} value={platform}>
                  {PLATFORM_NAMES[platform]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="productId" className={labelClass}>
              {text.product}
            </label>
            <input id="productId" name="productId" required maxLength={100} pattern="\S+" autoComplete="off" className={fieldClass} />
          </div>
        </div>
        <div>
          <label htmlFor="course" className={labelClass}>
            {text.course}
          </label>
          <select id="course" name="course" required className={fieldClass}>
            {courses.map(({ course, name }) => (
              <option key={course} value={course}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={pending}>
          {text.link}
        </Button>
      </form>
      {feedback}
    </div>
  )
}
