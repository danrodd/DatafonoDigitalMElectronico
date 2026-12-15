import { describe, expect, it } from 'vitest'
import { detectLocale, isLocale, pickLocale } from './locale'

describe('detectLocale', () => {
  it.each([
    ['es-CO', 'es'],
    ['es', 'es'],
    ['ES-es', 'es'],
    ['es_419', 'es'],
    ['en-US', 'en'],
    ['pt-BR', 'en'],
    ['', 'en'],
    [undefined, 'en'],
    [null, 'en'],
  ] as const)('%s -> %s', (language, locale) => {
    expect(detectLocale(language)).toBe(locale)
  })

  it('does not mistake other languages that merely start with "es" letters', () => {
    expect(detectLocale('est')).toBe('en')
  })
})

describe('pickLocale', () => {
  it('follows the phone language when nothing was chosen', () => {
    expect(pickLocale(null, 'es-CO')).toBe('es')
    expect(pickLocale(null, 'en-US')).toBe('en')
  })

  it('lets a stored choice win over the phone language', () => {
    expect(pickLocale('en', 'es-CO')).toBe('en')
    expect(pickLocale('es', 'en-US')).toBe('es')
  })
})

describe('isLocale', () => {
  it('accepts only the shipped locales', () => {
    expect(isLocale('es')).toBe(true)
    expect(isLocale('en')).toBe(true)
    expect(isLocale('pt')).toBe(false)
    expect(isLocale(null)).toBe(false)
  })
})
