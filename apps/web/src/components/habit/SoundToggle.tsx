'use client'

import { Volume2, VolumeX } from 'lucide-react'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { setSoundOn, sounds, useSoundOn } from '@/lib/sound'

// Turns the move sounds on and off. The choice is kept in the browser for every screen. A finger's
// 40 px everywhere; a tight row takes the extra back with a negative margin.
export function SoundToggle({ className }: { className?: string }) {
  const on = useSoundOn()
  const { t } = useI18n()
  const label = on ? t.habit.sound.on : t.habit.sound.off
  const Icon = on ? Volume2 : VolumeX

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t.habit.sound.toggle}
      title={label}
      onClick={() => {
        setSoundOn(!on)
        // Turning it on plays a note: the student hears what they chose.
        if (!on) sounds.correct(1)
      }}
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] text-ink-500 hover:text-ink-900 hover:bg-surface-sunken transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        className,
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  )
}
