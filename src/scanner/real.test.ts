/// <reference types="node" />
// Real phone photos of our cards (only the code strip is kept), read at full resolution.
import { readFileSync } from 'node:fs'
import { decode as decodeJpeg } from 'jpeg-js'
import { describe, expect, it } from 'vitest'
import { CARD_CODES } from '../domain/cards'
import { decode } from './decode'
import type { Frame } from './image'
import { rotate180 } from './testing'

const isKnown = (code: string) => Object.hasOwn(CARD_CODES, code)

function load(name: string): Frame {
  const url = new URL(`../../tests/fixtures/cards/real/${name}.jpg`, import.meta.url)
  return decodeJpeg(readFileSync(url), { useTArray: true, formatAsRGBA: true })
}

const PHOTOS: [string, string][] = [
  ['P7', '.RRL.'],
  ['P8', '.RLLR'], // heavily worn
  ['P9', '.RRLL'],
  ['P14', '.LLRR'],
  ['P16', '.LLL.'],
  ['P17', '.LRLR'],
  ['P18', '.LLLL'],
]

describe('decode: real photos', () => {
  it.each(PHOTOS)('%s upright reads %s', (name, code) => {
    expect(CARD_CODES[code]).toBe(name)
    expect(decode(load(name), isKnown)).toBe(code)
  })

  it.each(PHOTOS)('%s upside down reads %s', (name, code) => {
    expect(decode(rotate180(load(name)), isKnown)).toBe(code)
  })
})
