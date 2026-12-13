import { describe, it, expect } from 'vitest'
import { localizedPath, routeRequest, splitLocalePrefix, switchLocalePath } from '../negotiate'

describe('splitLocalePrefix', () => {
  it('takes the language off the start of the path', () => {
    expect(splitLocalePrefix('/en')).toEqual({ locale: 'en', pathname: '/' })
    expect(splitLocalePrefix('/es/diagnostico')).toEqual({ locale: 'es', pathname: '/diagnostico' })
    expect(splitLocalePrefix('/pt/openings/abertura-do-bispo')).toEqual({ locale: 'pt', pathname: '/openings/abertura-do-bispo' })
  })

  it('leaves alone a path that only starts with the same letters', () => {
    expect(splitLocalePrefix('/english')).toEqual({ locale: null, pathname: '/english' })
    expect(splitLocalePrefix('/openings')).toEqual({ locale: null, pathname: '/openings' })
    expect(splitLocalePrefix('/')).toEqual({ locale: null, pathname: '/' })
  })
})

describe('routeRequest (what the proxy does)', () => {
  it('serves /en with English, keeps the address and remembers the choice', () => {
    expect(routeRequest({ pathname: '/en', cookie: undefined })).toEqual({
      kind: 'rewrite',
      pathname: '/',
      locale: 'en',
      setCookie: true,
    })
  })

  it('does not rewrite the cookie when it already says the same language', () => {
    expect(routeRequest({ pathname: '/es/diagnostico', cookie: 'es' })).toEqual({
      kind: 'rewrite',
      pathname: '/diagnostico',
      locale: 'es',
      setCookie: false,
    })
  })

  it('sends /pt to the address without prefix, Portuguese being the default', () => {
    expect(routeRequest({ pathname: '/pt/profile', cookie: 'en' })).toEqual({
      kind: 'redirect',
      pathname: '/profile',
      locale: 'pt',
      setCookie: true,
    })
  })

  it('without prefix, the saved choice wins', () => {
    expect(routeRequest({ pathname: '/openings', cookie: 'es' })).toEqual({
      kind: 'next',
      pathname: '/openings',
      locale: 'es',
      setCookie: false,
    })
  })

  // The browser language is not a choice: an English browser opening the root saw the menu in
  // English and the Portuguese courses mixed with it. Only /en, /es and the switcher change it.
  it('without prefix and without a saved choice, it is always Portuguese', () => {
    expect(routeRequest({ pathname: '/', cookie: undefined })).toEqual({
      kind: 'next',
      pathname: '/',
      locale: 'pt',
      setCookie: false,
    })
    expect(routeRequest({ pathname: '/', cookie: 'klingon' })).toMatchObject({ locale: 'pt' })
  })

  it('does not even take the browser language as input', () => {
    // @ts-expect-error the Accept-Language header is not part of the decision any more
    expect(routeRequest({ pathname: '/openings', cookie: undefined, acceptLanguage: 'en-US,en;q=0.9' })).toMatchObject({
      locale: 'pt',
    })
  })
})

describe('paths for links', () => {
  it('writes the public address of a page in each language: Portuguese without prefix', () => {
    expect(localizedPath('/', 'pt')).toBe('/')
    expect(localizedPath('/', 'en')).toBe('/en')
    expect(localizedPath('/diagnostico', 'es')).toBe('/es/diagnostico')
  })

  it('the language switcher always uses a prefix, so the proxy saves the choice', () => {
    expect(switchLocalePath('/', 'pt')).toBe('/pt')
    expect(switchLocalePath('/en/openings', 'es')).toBe('/es/openings')
    expect(switchLocalePath('/profile', 'en')).toBe('/en/profile')
  })
})
