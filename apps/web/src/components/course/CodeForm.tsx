import { buttonClasses } from '@/components/ui'
import type { Messages } from '@/i18n/messages'

/**
 * Where a code is typed. A plain form: it opens the same address the e-mail does, so there is one
 * way to use a code, with an account or without.
 */
export function CodeForm({ typed = '', t }: { typed?: string; t: Messages['access']['redeem'] }) {
  return (
    <form action="/resgatar" method="get" className="w-full max-w-md text-left">
      <label htmlFor="access-code" className="mb-1.5 block text-body text-ink-700">
        {t.codeLabel}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="access-code"
          name="codigo"
          required
          maxLength={40}
          defaultValue={typed}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="XXXX-XXXX-XXXX"
          className="h-12 w-full min-w-0 rounded-[3px] border border-border-strong bg-paper px-4 text-body uppercase tracking-wide text-ink-900 placeholder:text-ink-500 focus:outline-none focus-visible:shadow-focus sm:flex-1"
        />
        <button type="submit" className={buttonClasses({ size: 'lg' })}>
          {t.open}
        </button>
      </div>
    </form>
  )
}
