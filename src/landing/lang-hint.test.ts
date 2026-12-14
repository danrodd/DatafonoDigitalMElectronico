import { describe, expect, it } from 'vitest'
import { shouldSuggest } from './lang-hint'

describe('shouldSuggest', () => {
  it('stays quiet when the browser matches the page', () => {
    expect(shouldSuggest('es', 'es-CO', null)).toBe(false)
    expect(shouldSuggest('en', 'en-US', null)).toBe(false)
  })

  it('suggests English on the Spanish page to non-Spanish browsers', () => {
    expect(shouldSuggest('es', 'en-GB', null)).toBe(true)
    expect(shouldSuggest('es', 'fr', null)).toBe(true)
  })

  it('suggests Spanish on the English page only to Spanish browsers', () => {
    expect(shouldSuggest('en', 'es-419', null)).toBe(true)
    expect(shouldSuggest('en', 'fr-FR', null)).toBe(false)
  })

  it('never suggests again once the user chose or dismissed', () => {
    expect(shouldSuggest('es', 'en-US', 'dismissed')).toBe(false)
    expect(shouldSuggest('en', 'es', 'es')).toBe(false)
  })

  it('stays quiet without a browser language', () => {
    expect(shouldSuggest('es', undefined, null)).toBe(false)
    expect(shouldSuggest('es', '', null)).toBe(false)
  })
})
