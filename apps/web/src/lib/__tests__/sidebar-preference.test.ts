import { describe, expect, it } from 'vitest'
import {
  SIDEBAR_COOKIE,
  isSidebarShortcut,
  parseSidebarCollapsed,
  sidebarCookieValue,
} from '@/lib/sidebar-preference'

describe('parseSidebarCollapsed', () => {
  it('reads only the two saved values', () => {
    expect(parseSidebarCollapsed('1')).toBe(true)
    expect(parseSidebarCollapsed('0')).toBe(false)
  })

  it('says nothing about a missing or unknown value, so the caller keeps its default', () => {
    expect(parseSidebarCollapsed(null)).toBeNull()
    expect(parseSidebarCollapsed(undefined)).toBeNull()
    expect(parseSidebarCollapsed('')).toBeNull()
    expect(parseSidebarCollapsed('true')).toBeNull()
  })
})

describe('sidebarCookieValue', () => {
  it('writes a cookie the server can read back, for the whole site and a year', () => {
    const cookie = sidebarCookieValue(true)
    expect(cookie.startsWith(`${SIDEBAR_COOKIE}=1;`)).toBe(true)
    expect(cookie).toContain('path=/')
    expect(cookie).toContain('max-age=31536000')
    expect(cookie).toContain('samesite=lax')
    expect(sidebarCookieValue(false).startsWith(`${SIDEBAR_COOKIE}=0;`)).toBe(true)
  })

  it('round-trips through the parser', () => {
    const value = sidebarCookieValue(true).split(';')[0].split('=')[1]
    expect(parseSidebarCollapsed(value)).toBe(true)
  })
})

describe('isSidebarShortcut', () => {
  const press = (over: Partial<Parameters<typeof isSidebarShortcut>[0]> = {}) =>
    isSidebarShortcut({ key: '[', ctrlKey: false, metaKey: false, altKey: false, target: null, ...over })

  it('toggles on a plain [', () => {
    expect(press()).toBe(true)
  })

  it('ignores other keys, including the arrows that step through the lesson', () => {
    expect(press({ key: ']' })).toBe(false)
    expect(press({ key: 'ArrowLeft' })).toBe(false)
    expect(press({ key: 'b' })).toBe(false)
  })

  it('leaves browser and system shortcuts alone (Ctrl+[ and Cmd+[ go back in some browsers)', () => {
    expect(press({ ctrlKey: true })).toBe(false)
    expect(press({ metaKey: true })).toBe(false)
  })

  it('accepts AltGr+[ (Ctrl+Alt on Windows), how Spanish and German keyboards type it', () => {
    expect(press({ ctrlKey: true, altKey: true })).toBe(true)
  })

  it('does not steal the key while the student types', () => {
    expect(press({ target: { tagName: 'INPUT' } })).toBe(false)
    expect(press({ target: { tagName: 'TEXTAREA' } })).toBe(false)
    expect(press({ target: { tagName: 'SELECT' } })).toBe(false)
    expect(press({ target: { tagName: 'DIV', isContentEditable: true } })).toBe(false)
    expect(press({ target: { tagName: 'BUTTON' } })).toBe(true)
  })
})
