'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Cpu } from 'lucide-react'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { useGameStore } from '@/store/GameStore'

// Opens the current board in a free game against Stockfish, to try the position out.
export function PlayFromHere({ className }: { className?: string }) {
  const fen = useGameStore((s) => s.fen)
  const playerColor = useGameStore((s) => s.playerColor)
  const pathname = usePathname()
  const { t } = useI18n()
  const query = new URLSearchParams({ fen, color: playerColor, from: pathname })

  return (
    <Link
      href={`/play?${query.toString()}`}
      className={cn('inline-flex items-center gap-1.5 text-caption font-semibold text-accent hover:text-accent-hover transition-colors', className)}
    >
      <Cpu className="w-4 h-4" aria-hidden />
      {t.chess.coach.playFromHere}
    </Link>
  )
}
