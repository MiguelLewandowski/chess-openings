import type { Square } from '@/lib/board/squares'
import type { ShutSquare } from '@/lib/challenge-proof'

// The squares around a king with nowhere to go, as challenge.css lights them: one after the other.
export function shutMarks(shut: readonly ShutSquare[] = []): Map<Square, string> {
  return new Map(shut.map(({ square, by }, i) => [square, `${by === 'own' ? 'own' : 'shut'} n${i}`]))
}
