import type { GamePlatform } from '@chess-openings/domain'
import { buttonClasses } from '@/components/ui'
import { PLATFORM_LABEL } from '@/lib/diagnosis'
import { getI18n } from '@/i18n/server'
import { format } from '@/i18n/format'

const PLATFORMS: GamePlatform[] = ['lichess', 'chesscom']

// A plain GET form: the result has its own address (shareable, and it works without JavaScript).
export default async function DiagnosisForm({ platform, username }: { platform: GamePlatform; username: string }) {
  const { t } = await getI18n()
  const text = t.diagnosis.form
  return (
    <form action="/diagnostico" method="get" className="mt-8 rounded-[14px] border border-border-default bg-surface-card p-4 sm:p-5 shadow-sm">
      <fieldset>
        <legend className="text-[13px] font-semibold text-ink-700 mb-2">{text.where}</legend>
        <div className="grid grid-cols-2 gap-2">
          {PLATFORMS.map((value) => (
            <label
              key={value}
              className="flex items-center gap-2.5 h-11 px-3.5 rounded-[8px] border border-border-default bg-surface-raised cursor-pointer text-[15px] font-medium text-ink-800 has-[:checked]:border-accent has-[:checked]:bg-accent-subtle has-[:checked]:text-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/40"
            >
              <input type="radio" name="plataforma" value={value} defaultChecked={value === platform} className="accent-(--color-accent)" />
              {PLATFORM_LABEL[value]}
            </label>
          ))}
        </div>
      </fieldset>

      <label htmlFor="usuario" className="block text-[13px] font-semibold text-ink-700 mt-4 mb-2">
        {text.username}
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id="usuario"
          name="usuario"
          required
          defaultValue={username}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          pattern="[A-Za-z0-9_\-]{2,30}"
          title={text.usernameRule}
          placeholder={text.placeholder}
          className="w-full sm:flex-1 h-12 px-3.5 rounded-[8px] border border-border-default bg-surface-card text-[16px] text-ink-900 placeholder:text-ink-300 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
        />
        <button type="submit" className={buttonClasses({ size: 'lg' })}>
          {text.submit}
        </button>
      </div>
      <p className="mt-3 text-[13px] text-ink-400 leading-relaxed">
        {format(text.note, PLATFORM_LABEL)}
      </p>
    </form>
  )
}
