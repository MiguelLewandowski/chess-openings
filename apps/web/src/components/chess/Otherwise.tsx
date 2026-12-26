'use client'

import { useNarration } from '@/hooks/useNarration'
import { useI18n } from '@/i18n/client'
import { coachLine } from '@/lib/coach-message'
import { GlossaryText } from './GlossaryText'

// The normal move, for a game where the idea of the line never comes.
export function Otherwise({ text }: { text: string }) {
  const { t } = useI18n()
  const said = useNarration(coachLine.text(text))
  return (
    <div className="ls-otherwise">
      <h3>{t.play.next.otherwise}</h3>
      <p>
        <GlossaryText text={said.text} language={said.language} />
      </p>
    </div>
  )
}
