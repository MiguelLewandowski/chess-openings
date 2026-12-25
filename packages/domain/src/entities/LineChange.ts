// Whether the new version of a line asks for moves whoever played the old one has not seen. A line
// that only got shorter does not: they played all of it.
export const lineChanged = (before: readonly string[], after: readonly string[]): boolean => after.some((san, ply) => san !== before[ply])
