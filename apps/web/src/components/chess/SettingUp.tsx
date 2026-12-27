'use client'

import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n/client'

export const SLOW_MS = 8000

// What the page says while the lesson is on its way, and a way out when it takes too long.
export function SettingUp() {
  const { t } = useI18n()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), SLOW_MS)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <div className="ls-paper">
      <div className="ls-body">
        <p className="ls-voice" role="status">
          {slow ? t.lesson.loadingSlow : t.lesson.loading}
        </p>
      </div>
      <div className="ls-foot">
        {slow && (
          <button type="button" className="ls-button" onClick={() => window.location.reload()}>
            {t.play.close.retry}
          </button>
        )}
      </div>
    </div>
  )
}
