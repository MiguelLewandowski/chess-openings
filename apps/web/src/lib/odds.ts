// A share of the games as something one can picture: "1 in 3". Under this, nobody pictures it.
const RARE = 0.075

const RATIOS = [
  [1, 10], [1, 8], [1, 6], [1, 5], [1, 4], [3, 10], [1, 3], [4, 10], [1, 2], [6, 10], [2, 3], [7, 10], [3, 4], [8, 10], [9, 10],
] as const

export function odds(share: number | null | undefined): { k: number; n: number } | null {
  if (!share || share < RARE) return null
  const [k, n] = RATIOS.reduce((best, ratio) => (Math.abs(ratio[0] / ratio[1] - share) < Math.abs(best[0] / best[1] - share) ? ratio : best))
  return { k, n }
}
