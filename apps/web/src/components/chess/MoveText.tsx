'use client'

import { formatMoves, useNotationStyle } from '@/lib/notation-preference'

// Text that may contain moves (a coach comment, a lesson title), shown the way the student
// chose: spelled out or in notation. Usable from Server Components.
export function MoveText({ text }: { text: string }) {
  const style = useNotationStyle()
  return <>{formatMoves(text, style, 'pt')}</>
}
