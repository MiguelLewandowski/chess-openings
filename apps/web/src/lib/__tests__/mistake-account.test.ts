import { describe, it, expect } from 'vitest'
import { parseMistakeAccount } from '../mistake-account'

describe('parseMistakeAccount', () => {
  it('should read a saved platform and username', () => {
    expect(parseMistakeAccount('lichess:Some_one')).toEqual({ platform: 'lichess', username: 'Some_one' })
    expect(parseMistakeAccount('chesscom:abc-12')).toEqual({ platform: 'chesscom', username: 'abc-12' })
  })

  it('should ignore anything else', () => {
    expect(parseMistakeAccount(null)).toBeNull()
    expect(parseMistakeAccount('fics:someone')).toBeNull()
    expect(parseMistakeAccount('lichess:a')).toBeNull()
    expect(parseMistakeAccount('lichess:<script>')).toBeNull()
  })
})
