// What comes back for review by itself: a lesson's line and its Trap cards. A Critical card asks
// for a move the lesson's own line already asks for, so a date of its own would only charge the
// same move twice; it stays in the lesson, as practice.
export function comesBackForReview<K extends 'CRITICAL' | 'TRAP' | null>(cardKind: K): cardKind is Exclude<K, 'CRITICAL'> {
  return cardKind !== 'CRITICAL'
}
