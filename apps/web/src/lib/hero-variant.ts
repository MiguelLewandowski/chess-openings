// The landing's first screen under study (17/12/2026): three ways of opening on the real lesson,
// picked with ?hero=a|b|c only to compare them. Without the parameter the landing is unchanged.
export type HeroVariant = 'a' | 'b' | 'c'

const VARIANTS: readonly HeroVariant[] = ['a', 'b', 'c']

export function parseHeroVariant(value: string | string[] | undefined): HeroVariant | null {
  const raw = Array.isArray(value) ? value[0] : value
  const variant = raw?.trim().toLowerCase()
  return VARIANTS.find((v) => v === variant) ?? null
}
