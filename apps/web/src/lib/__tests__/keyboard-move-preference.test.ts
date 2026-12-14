import { describe, expect, it } from 'vitest'
import { parseKeyboardMoveOpen, readKeyboardMoveOpen, saveKeyboardMoveOpen } from '@/lib/keyboard-move-preference'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

describe('keyboard move panel preference', () => {
  it('starts closed unless the student opened it in this session', () => {
    expect(parseKeyboardMoveOpen(null)).toBe(false)
    expect(parseKeyboardMoveOpen('0')).toBe(false)
    expect(parseKeyboardMoveOpen('anything')).toBe(false)
    expect(parseKeyboardMoveOpen('1')).toBe(true)
  })

  it('remembers opening and closing', () => {
    const storage = memoryStorage()
    expect(readKeyboardMoveOpen(storage)).toBe(false)
    saveKeyboardMoveOpen(storage, true)
    expect(readKeyboardMoveOpen(storage)).toBe(true)
    saveKeyboardMoveOpen(storage, false)
    expect(readKeyboardMoveOpen(storage)).toBe(false)
  })

  it('stays closed when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readKeyboardMoveOpen(blocked)).toBe(false)
    expect(() => saveKeyboardMoveOpen(blocked, true)).not.toThrow()
  })
})
