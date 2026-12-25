import { describe, it, expect } from 'vitest'
import { ACCESS_CODE_ALPHABET, accessCodeStatus, generateAccessCode, normalizeAccessCode } from '../AccessCode'

// Deterministic "random" source: returns the bytes it was given, in order.
function bytesFrom(values: number[]) {
  let i = 0
  return (size: number) => Uint8Array.from({ length: size }, () => values[i++ % values.length])
}

describe('generateAccessCode', () => {
  it('makes three groups of four characters from the unambiguous alphabet', () => {
    const code = generateAccessCode(bytesFrom([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]))
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(code.slice(0, 4)).toBe(ACCESS_CODE_ALPHABET.slice(0, 4))
  })

  it('never uses characters people confuse (0/O, 1/I/L)', () => {
    expect(ACCESS_CODE_ALPHABET).not.toMatch(/[01OIL]/)
  })

  it('discards bytes that would bias the alphabet instead of wrapping them', () => {
    // 255 is past the last multiple of the alphabet size: skipped, the next byte is used.
    const code = generateAccessCode(bytesFrom([255, 0]))
    expect(code[0]).toBe(ACCESS_CODE_ALPHABET[0])
  })

  it('gives different codes for different random bytes', () => {
    const a = generateAccessCode(bytesFrom([1, 2, 3]))
    const b = generateAccessCode(bytesFrom([4, 5, 6]))
    expect(a).not.toBe(b)
  })
})

describe('normalizeAccessCode', () => {
  it('accepts the code typed in lower case, with spaces or without hyphens', () => {
    expect(normalizeAccessCode(' abcd efgh-jkmn ')).toBe('ABCD-EFGH-JKMN')
    expect(normalizeAccessCode('abcdefghjkmn')).toBe('ABCD-EFGH-JKMN')
  })

  it('returns null for something that cannot be a code', () => {
    expect(normalizeAccessCode('abc')).toBeNull()
    expect(normalizeAccessCode('ABCD-EFGH-JKM!')).toBeNull()
    expect(normalizeAccessCode('')).toBeNull()
  })
})

describe('accessCodeStatus', () => {
  const now = new Date('2026-12-24T12:00:00Z')
  const code = { usedCount: 0, maxUses: 1, expiresAt: null }

  it('is ready while there is a use left and it has not expired', () => {
    expect(accessCodeStatus(code, now)).toBe('ready')
    expect(accessCodeStatus({ ...code, expiresAt: new Date('2026-12-24T12:00:01Z') }, now)).toBe('ready')
  })

  it('is used once every use was spent, and expired from its last moment on', () => {
    expect(accessCodeStatus({ ...code, usedCount: 1 }, now)).toBe('used')
    expect(accessCodeStatus({ ...code, expiresAt: now }, now)).toBe('expired')
  })

  it('is refunded, not expired, once the refund took its uses away', () => {
    expect(accessCodeStatus({ usedCount: 1, maxUses: 0, expiresAt: now }, now)).toBe('refunded')
    expect(accessCodeStatus({ usedCount: 0, maxUses: 0, expiresAt: null }, now)).toBe('refunded')
  })
})
