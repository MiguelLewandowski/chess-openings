import { describe, expect, it } from 'vitest'
import { GUEST_NAME, guestEmail, isGuestEmail } from '../GuestAccount'

describe('GuestAccount', () => {
  it('builds a synthetic e-mail on a reserved domain that never receives mail', () => {
    expect(guestEmail('abc-123')).toBe('visitante-abc-123@visitante.invalid')
  })

  it('recognises a guest by its e-mail', () => {
    expect(isGuestEmail(guestEmail('abc-123'))).toBe(true)
    expect(isGuestEmail('VISITANTE-ABC@VISITANTE.INVALID')).toBe(true)
  })

  it('does not mistake a real account for a guest', () => {
    expect(isGuestEmail('aluno@example.com')).toBe(false)
    expect(isGuestEmail('visitante@gmail.com')).toBe(false)
    expect(isGuestEmail('x@visitante.invalid.com')).toBe(false)
  })

  it('names the guest "Visitante"', () => {
    expect(GUEST_NAME).toBe('Visitante')
  })
})
