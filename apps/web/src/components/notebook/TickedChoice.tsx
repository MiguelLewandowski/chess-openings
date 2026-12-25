import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { CheckBox } from './Notebook'

export interface TickedOption<V extends string> {
  value: V
  label: ReactNode
  lang?: string
}

// One choice filled in by hand: every option in sight, the tick on the one that holds. Named by
// `labelledBy`, or by `label` when nothing on the page says it.
export function TickedChoice<V extends string>({
  options,
  value,
  onChoose,
  disabled = false,
  label,
  labelledBy,
  className = 'flex flex-wrap gap-x-7',
}: {
  options: TickedOption<V>[]
  // Null: nothing ticked yet.
  value: V | null
  onChoose: (value: V) => void
  disabled?: boolean
  label?: string
  labelledBy?: string
  className?: string
}) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} aria-labelledby={labelledBy} className={className}>
      {options.map((option) => {
        const chosen = option.value === value
        return (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-2.5 rounded-[4px] text-body leading-9 text-ink-900 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)"
          >
            <input type="radio" name={name} value={option.value} checked={chosen} disabled={disabled} onChange={() => onChoose(option.value)} className="sr-only" />
            <CheckBox done={chosen} />
            <span lang={option.lang} className={cn(chosen && 'font-semibold')}>{option.label}</span>
          </label>
        )
      })}
    </div>
  )
}
