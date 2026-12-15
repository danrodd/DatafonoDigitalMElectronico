import { afterEach, describe, expect, it } from 'vitest'
import { DEEDS } from '../domain/cards'
import { en } from './en'
import { es } from './es'
import { createTranslator, getLocale, setLocale, t as translate } from './index'

const messages = {
  greeting: 'Hola',
  joined: '{name} se une a la partida',
  paid: '{name} paga {amount}',
  builtin: 'Valor {toString}',
}

describe('createTranslator', () => {
  const t = createTranslator(messages)

  it('returns the message for a key', () => {
    expect(t('greeting')).toBe('Hola')
  })

  it('fills placeholders with params', () => {
    expect(t('joined', { name: 'Yate' })).toBe('Yate se une a la partida')
  })

  it('accepts numbers as params', () => {
    expect(t('paid', { name: 'Auto', amount: 200 })).toBe('Auto paga 200')
  })

  it('leaves a placeholder untouched when its param is missing', () => {
    expect(t('paid', { name: 'Auto' })).toBe('Auto paga {amount}')
  })

  it('ignores inherited object keys such as toString', () => {
    expect(t('builtin')).toBe('Valor {toString}')
  })
})

describe('dictionaries', () => {
  it('English defines exactly the Spanish keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
  })

  it('English keeps every placeholder of the Spanish message', () => {
    const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(es) as (keyof typeof es)[]) {
      expect(placeholders(en[key]), key).toEqual(placeholders(es[key]))
    }
  })

  it('has no empty English message', () => {
    for (const [key, value] of Object.entries(en)) expect(value.trim(), key).not.toBe('')
  })
})

describe('English property names', () => {
  const OFFICIAL_US = [
    'Mediterranean Avenue',
    'Baltic Avenue',
    'Oriental Avenue',
    'Vermont Avenue',
    'Connecticut Avenue',
    'St. Charles Place',
    'States Avenue',
    'Virginia Avenue',
    'St. James Place',
    'Tennessee Avenue',
    'New York Avenue',
    'Kentucky Avenue',
    'Indiana Avenue',
    'Illinois Avenue',
    'Atlantic Avenue',
    'Ventnor Avenue',
    'Marvin Gardens',
    'Pacific Avenue',
    'North Carolina Avenue',
    'Pennsylvania Avenue',
    'Park Place',
    'Boardwalk',
  ]
  const name = (i: number) => en[`property.${i}` as keyof typeof en]

  it('are the 22 official US names in board order', () => {
    expect(DEEDS.map((_, i) => name(i))).toEqual(OFFICIAL_US)
  })

  it('put Boardwalk on the most expensive deed and Mediterranean on the cheapest', () => {
    const prices = DEEDS.map((d) => d.price)
    expect(name(prices.indexOf(Math.max(...prices)))).toBe('Boardwalk')
    expect(name(prices.indexOf(Math.min(...prices)))).toBe('Mediterranean Avenue')
  })

  it('match the colour groups of the classic board', () => {
    expect(DEEDS[20].group).toBe('darkBlue') // Park Place
    expect(DEEDS[16].group).toBe('yellow') // Marvin Gardens
    expect(DEEDS[5].group).toBe('pink') // St. Charles Place
  })
})

describe('active locale', () => {
  afterEach(() => setLocale('es'))

  it('starts in Spanish', () => {
    expect(getLocale()).toBe('es')
    expect(translate('property.21')).toBe('El Muelle')
  })

  it('switches every message to the chosen locale', () => {
    setLocale('en')
    expect(getLocale()).toBe('en')
    expect(translate('property.21')).toBe('Boardwalk')
    expect(translate('line.playerJoined', { player: 'Car' })).toBe('Car joins the game')
  })
})
