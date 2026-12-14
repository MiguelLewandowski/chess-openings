'use client'

import { useState } from 'react'
import { Trash2, Loader2 } from 'lucide-react'
import type { OpeningSummary } from '@chess-openings/domain'
import { deleteOpening } from '@/app/actions/opening.actions'
import { cn } from '@/lib/cn'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

// Deleting is an admin action; the API enforces it too, the flag only keeps the button away from
// students. A family entry stands for one of its paths (the chosen one, or the calmest):
// deleting removes that path only, so the confirmation names it.
export function DeleteOpeningButton({ opening, className }: { opening: OpeningSummary; className?: string }) {
  const { t: messages } = useI18n()
  const t = messages.openings.card
  const [isDeleting, setIsDeleting] = useState(false)
  const deletedName = opening.paths.find((path) => path.id === opening.id)?.name ?? opening.name

  const handleDelete = async () => {
    if (!window.confirm(format(t.confirmDelete, { name: deletedName }))) return
    setIsDeleting(true)
    const result = await deleteOpening(opening.id)
    if (!result.success) {
      alert(result.error)
      setIsDeleting(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={isDeleting}
      className={cn('p-2 rounded-[6px] bg-surface-card/90 text-ink-500 hover:text-danger hover:bg-danger-soft transition-colors', className)}
      title={format(t.delete, { name: deletedName })}
      aria-label={format(t.delete, { name: deletedName })}
    >
      {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
    </button>
  )
}
