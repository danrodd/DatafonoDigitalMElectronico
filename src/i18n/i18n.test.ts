import { describe, expect, it } from 'vitest'
import { createTranslator } from './index'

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
