import { describe, it, expect } from 'vitest'
import { localizedPath, negotiateLocale, routeRequest, splitLocalePrefix, switchLocalePath } from '../negotiate'

describe('negotiateLocale (Accept-Language on the first visit)', () => {
  it('picks the first language the app has, by the browser order and weights', () => {
    expect(negotiateLocale('en-US,en;q=0.9')).toBe('en')
    expect(negotiateLocale('es-AR,es;q=0.9,en;q=0.8')).toBe('es')
    expect(negotiateLocale('pt-PT,pt;q=0.9,en;q=0.5')).toBe('pt')
    expect(negotiateLocale('fr-FR,fr;q=0.9,es;q=0.7,en;q=0.8')).toBe('en')
  })

  it('follows the weights even when they come out of order', () => {
    expect(negotiateLocale('pt;q=0.3,es;q=0.9')).toBe('es')
  })

  it('ignores a language refused with q=0 and the wildcard', () => {
    expect(negotiateLocale('en;q=0,es;q=0.5')).toBe('es')
    expect(negotiateLocale('*')).toBe('pt')
  })

  it('falls back to Portuguese without a header or a known language', () => {
    expect(negotiateLocale(null)).toBe('pt')
    expect(negotiateLocale('')).toBe('pt')
    expect(negotiateLocale('de-DE,fr;q=0.8')).toBe('pt')
    expect(negotiateLocale('garbage;;;q=abc')).toBe('pt')
  })
})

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
    expect(routeRequest({ pathname: '/en', cookie: undefined, acceptLanguage: 'pt-BR' })).toEqual({
      kind: 'rewrite',
      pathname: '/',
      locale: 'en',
      setCookie: true,
    })
  })

  it('does not rewrite the cookie when it already says the same language', () => {
    expect(routeRequest({ pathname: '/es/diagnostico', cookie: 'es', acceptLanguage: null })).toEqual({
      kind: 'rewrite',
      pathname: '/diagnostico',
      locale: 'es',
      setCookie: false,
    })
  })

  it('sends /pt to the address without prefix, Portuguese being the default', () => {
    expect(routeRequest({ pathname: '/pt/profile', cookie: 'en', acceptLanguage: null })).toEqual({
      kind: 'redirect',
      pathname: '/profile',
      locale: 'pt',
      setCookie: true,
    })
  })

  it('without prefix, the saved choice wins over the browser language', () => {
    expect(routeRequest({ pathname: '/openings', cookie: 'es', acceptLanguage: 'en-US' })).toEqual({
      kind: 'next',
      pathname: '/openings',
      locale: 'es',
      setCookie: false,
    })
  })

  it('on a first visit without prefix, follows the browser language', () => {
    expect(routeRequest({ pathname: '/', cookie: undefined, acceptLanguage: 'en-GB,en;q=0.9' })).toMatchObject({
      kind: 'next',
      locale: 'en',
    })
    expect(routeRequest({ pathname: '/', cookie: 'klingon', acceptLanguage: 'es' })).toMatchObject({ locale: 'es' })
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
