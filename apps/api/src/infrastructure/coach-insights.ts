// The text a move carries, out of its JSON column.
export function commentOf(insights: unknown): string | null {
  if (typeof insights !== 'object' || insights === null || !('comment' in insights)) return null
  return typeof insights.comment === 'string' ? insights.comment : null
}
