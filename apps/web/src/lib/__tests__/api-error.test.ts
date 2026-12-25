import { expect, it } from 'vitest'
import { apiErrorCode } from '../api-error'

it('finds the code of a refusal, and nothing in any other error', () => {
  expect(apiErrorCode(new Error('API error 409: {"code":"PRESALE_CHANGED","message":"x"}'))).toBe('PRESALE_CHANGED')
  expect(apiErrorCode(new Error('API error 502: <html>'))).toBeNull()
  expect(apiErrorCode(new Error('API error 400: {"message":["amount"]}'))).toBeNull()
  expect(apiErrorCode(new Error('fetch failed'))).toBeNull()
  expect(apiErrorCode('x')).toBeNull()
})
