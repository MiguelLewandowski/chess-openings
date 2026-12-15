import { describe, it, expect } from 'vitest'
import { reminderLinkFailure } from '../study-reminders'

describe('reminderLinkFailure', () => {
  it('reads a 400 from the API as a link that is not ours', () => {
    expect(reminderLinkFailure(new Error('API error 400: {"message":"Invalid unsubscribe link."}'))).toBe('invalid')
  })

  it('reads anything else (API down, rate limit) as a failure worth retrying', () => {
    expect(reminderLinkFailure(new Error('API error 429: too many'))).toBe('failed')
    expect(reminderLinkFailure(new Error('fetch failed'))).toBe('failed')
    expect(reminderLinkFailure('weird')).toBe('failed')
  })
})
