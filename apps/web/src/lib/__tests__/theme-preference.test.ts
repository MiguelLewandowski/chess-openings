import { describe, expect, it } from 'vitest'
import { THEME_COOKIE, THEMES, parseTheme, themeAttribute, themeCookieValue } from '@/lib/theme-preference'

describe('parseTheme', () => {
  it('reads the three choices', () => {
    expect(parseTheme('system')).toBe('system')
    expect(parseTheme('light')).toBe('light')
    expect(parseTheme('dark')).toBe('dark')
  })

  it('follows the system when nothing or something unknown was saved', () => {
    expect(parseTheme(undefined)).toBe('system')
    expect(parseTheme(null)).toBe('system')
    expect(parseTheme('')).toBe('system')
    expect(parseTheme('sepia')).toBe('system')
  })

  it('offers the system first, as the default', () => {
    expect(THEMES).toEqual(['system', 'light', 'dark'])
  })
})

describe('themeAttribute', () => {
  it('marks the page only when the reader picked a side, so the system choice is left to CSS', () => {
    expect(themeAttribute('light')).toBe('light')
    expect(themeAttribute('dark')).toBe('dark')
    expect(themeAttribute('system')).toBeUndefined()
  })
})

describe('themeCookieValue', () => {
  it('writes a cookie the server reads back on the next page, for the whole site and a year', () => {
    const cookie = themeCookieValue('dark')
    expect(cookie.startsWith(`${THEME_COOKIE}=dark;`)).toBe(true)
    expect(cookie).toContain('path=/')
    expect(cookie).toContain('max-age=31536000')
    expect(cookie).toContain('samesite=lax')
  })
})
