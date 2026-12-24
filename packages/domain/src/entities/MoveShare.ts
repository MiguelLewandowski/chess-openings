// How often a move is played in its position by players of the course's level, 0–1, kept in
// Move.share. On the other side's moves it says how common the reply is; on the student's, how many
// already find the course's move. In a PGN it travels in the move's comment: [%share 0.527]

// Fewer games than this say nothing about what people play.
export const SHARE_MIN_GAMES = 30

export const writeShareTag = (share: number): string => `[%share ${share}]`

// `tag` is the text inside it. Throws when it is not a share.
export function readShareTag(tag: string | undefined): number | null {
  if (tag === undefined) return null
  const share = Number(tag)
  if (tag.trim() === '' || !(share >= 0 && share <= 1)) throw new Error(`Marca [%share] ilegível: "${tag}"`)
  return share
}
