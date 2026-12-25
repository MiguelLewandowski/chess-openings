// The code a creator sends to whoever bought the course on their own checkout. Random, not a
// sequence: 12 characters from 31 symbols are ~59 bits, far past what the rate-limited
// redeem endpoint lets anyone guess. Symbols people misread (0/O, 1/I/L) are left out.
export const ACCESS_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

const CODE_LENGTH = 12
const GROUP = 4
// Bytes at or past this value would make the first symbols more likely than the others.
const UNBIASED_LIMIT = 256 - (256 % ACCESS_CODE_ALPHABET.length)

// `randomBytes` is the source of randomness (the API passes Node's crypto), so the domain
// stays free of platform imports and tests can make it deterministic.
export type RandomBytes = (size: number) => Uint8Array

export function generateAccessCode(randomBytes: RandomBytes): string {
  let symbols = ''
  while (symbols.length < CODE_LENGTH) {
    for (const byte of randomBytes(CODE_LENGTH)) {
      if (byte >= UNBIASED_LIMIT) continue
      symbols += ACCESS_CODE_ALPHABET[byte % ACCESS_CODE_ALPHABET.length]
      if (symbols.length === CODE_LENGTH) break
    }
  }
  return group(symbols)
}

// The code as typed: any case, with or without spaces and hyphens. Null when it cannot be one.
export function normalizeAccessCode(input: string): string | null {
  const symbols = input.toUpperCase().replace(/[\s-]/g, '')
  if (symbols.length !== CODE_LENGTH) return null
  if (![...symbols].every((symbol) => ACCESS_CODE_ALPHABET.includes(symbol))) return null
  return group(symbols)
}

// 'used' = every use was spent, maybe by the very student asking. 'refunded' = the purchase it came
// from was undone.
export type AccessCodeStatus = 'ready' | 'expired' | 'used' | 'refunded'

export function accessCodeStatus(
  { usedCount, maxUses, expiresAt }: { usedCount: number; maxUses: number; expiresAt: Date | null },
  now: Date,
): AccessCodeStatus {
  // Only a refund leaves a code without a single use (see ICourseSaleRepository.change).
  if (maxUses === 0) return 'refunded'
  if (expiresAt && expiresAt.getTime() <= now.getTime()) return 'expired'
  return usedCount >= maxUses ? 'used' : 'ready'
}

function group(symbols: string): string {
  return symbols.match(new RegExp(`.{${GROUP}}`, 'g'))?.join('-') ?? symbols
}
