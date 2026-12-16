'use client'

import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { setNotationStyle, useNotationStyle, type NotationStyle } from '@/lib/notation-preference'

const OPTIONS: { value: NotationStyle; label: 'algebraic' | 'words'; title: 'algebraicTitle' | 'wordsTitle' }[] = [
  { value: 'algebraic', label: 'algebraic', title: 'algebraicTitle' },
  { value: 'words', label: 'words', title: 'wordsTitle' },
]

// Small segmented control for how moves are written. The choice is kept in the browser and
// applies to every screen at once.
export function NotationToggle({ className }: { className?: string }) {
  const style = useNotationStyle()
  const { t } = useI18n()

  return (
    <div
      role="group"
      aria-label={t.chess.notation.group}
      className={cn('inline-flex items-center rounded-full border border-border-subtle bg-surface-sunken p-0.5', className)}
    >
      {OPTIONS.map((option) => {
        const selected = option.value === style
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            title={t.chess.notation[option.title]}
            onClick={() => setNotationStyle(option.value)}
            className={cn(
              'rounded-full px-2.5 py-1 text-caption font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              selected ? 'bg-surface-card text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-900',
            )}
          >
            {t.chess.notation[option.label]}
          </button>
        )
      })}
    </div>
  )
}
